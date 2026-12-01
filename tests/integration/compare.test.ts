import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, test } from 'node:test';

import { redisClient } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';
import { createApp } from '../../services/api-gateway/src/index';

// Needs local Postgres (migrations 001-002 + seeds applied) and Redis.
let server: Server;
let base: string;
let token: string;

async function compare(query: string) {
  const response = await fetch(`${base}/compare/${encodeURIComponent(query)}`, { headers: { authorization: `Bearer ${token}` } });
  return { status: response.status, json: (await response.json()) as any };
}

before(async () => {
  server = createApp().listen(0) as unknown as Server;
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
  const registered = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `compare-test-${Date.now()}@example.test`, password: 'Sup3rSecret99' })
  });
  token = ((await registered.json()) as any).tokens.accessToken;
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del(['compare:1:all', 'compare:10:all']);
});

after(async () => {
  await redisClient.del(['compare:1:all', 'compare:10:all']);
  await dbPool.query('DELETE FROM users WHERE email LIKE $1', ['compare-test-%@example.test']);
  server.close();
  await dbPool.end();
  await redisClient.quit();
});

test('compare returns the unified format with salts, Rx flag and sorted prices', async () => {
  const { status, json } = await compare('Metformin 500 Tablet');
  assert.equal(status, 200);
  assert.equal(json.match.status, 'matched');
  assert.equal(json.data.medicine.name, 'Metformin 500 Tablet');
  assert.deepEqual(json.data.medicine.salts, ['Metformin Hydrochloride 500 mg']);
  assert.equal(json.data.medicine.rxRequired, true);
  // The order is by rank score (price, delivery time, freshness), so it is not always the price order.
  const scores = json.data.prices.map((p: any) => p.rankScore);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  const lowest = Math.min(...json.data.prices.map((p: any) => p.sellingPrice));
  assert.ok(json.data.prices.some((p: any) => p.isCheapest));
  for (const p of json.data.prices) assert.equal(p.isCheapest, p.sellingPrice === lowest);
  assert.ok(json.data.prices[0].priceUpdatedAt);
});

test('different medicines give different results (no more hardcoded rows)', async () => {
  const metformin = await compare('Metformin 500 Tablet');
  const dolo = await compare('Dolo 650');
  assert.equal(dolo.status, 200);
  assert.equal(dolo.json.data.medicine.id, 10);
  assert.notEqual(dolo.json.data.medicine.id, metformin.json.data.medicine.id);
  assert.notDeepEqual(dolo.json.data.prices.map((p: any) => p.sellingPrice), metformin.json.data.prices.map((p: any) => p.sellingPrice));
});

test('a misspelled name still resolves; second call is served from cache', async () => {
  const typo = await compare('metformim 500 tablet');
  assert.equal(typo.status, 200);
  assert.equal(typo.json.data.medicine.id, 1);
  const again = await compare('Metformin 500 Tablet');
  assert.equal(again.json.source, 'cache');
});

test('unknown medicine is a 404', async () => {
  assert.equal((await compare('qzxvwk')).status, 404);
});

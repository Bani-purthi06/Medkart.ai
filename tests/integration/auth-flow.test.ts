import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, test } from 'node:test';

import { redisClient } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';
import { createApp } from '../../services/api-gateway/src/index';

// Needs the local Postgres (with migration 001 applied) and Redis from the Phase 0 setup.
const email = `flow-test-${Date.now()}@example.test`;
const password = 'Sup3rSecret99';
let server: Server;
let base: string;

async function call(path: string, init: { method?: string; body?: unknown; token?: string } = {}) {
  const response = await fetch(base + path, {
    method: init.method ?? (init.body ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

before(async () => {
  server = createApp().listen(0) as unknown as Server;
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
});

after(async () => {
  await dbPool.query('DELETE FROM users WHERE email LIKE $1', ['flow-test-%@example.test']);
  server.close();
  await dbPool.end();
  if (redisClient.isOpen) await redisClient.quit();
});

test('login -> protected route -> refresh -> reuse blocked -> logout', async () => {
  const registered = await call('/auth/register', { body: { email, password, fullName: 'Flow Test' } });
  assert.equal(registered.status, 201);
  assert.equal(registered.json.user.role, 'customer');
  assert.equal(registered.json.user.passwordHash, undefined);

  assert.equal((await call('/auth/register', { body: { email, password } })).status, 409);
  assert.equal((await call('/auth/register', { body: { email: 'weak-1@example.test', password: 'short' } })).status, 400);
  assert.equal((await call('/auth/login', { body: { email, password: 'wrong-password-1' } })).status, 401);
  assert.equal((await call('/auth/login', { body: { email: 'nobody@example.test', password } })).status, 401);

  const login = await call('/auth/login', { body: { email, password } });
  assert.equal(login.status, 200);
  const { accessToken, refreshToken } = login.json.tokens;

  assert.equal((await call('/auth/me')).status, 401);
  const me = await call('/auth/me', { token: accessToken });
  assert.equal(me.status, 200);
  assert.equal(me.json.user.email, email);

  assert.equal((await call('/compare/anything')).status, 401);
  assert.equal((await call('/compare/notarealdrug', { token: accessToken })).status, 404);
  assert.equal((await call('/compare/notarealdrug', { token: refreshToken })).status, 401);

  const refreshed = await call('/auth/refresh', { body: { refreshToken } });
  assert.equal(refreshed.status, 200);
  assert.notEqual(refreshed.json.tokens.refreshToken, refreshToken);

  assert.equal((await call('/auth/refresh', { body: { refreshToken } })).status, 401, 'old refresh token must not work twice');

  const latest = refreshed.json.tokens.refreshToken;
  assert.equal((await call('/auth/logout', { body: { refreshToken: latest } })).status, 204);
  assert.equal((await call('/auth/refresh', { body: { refreshToken: latest } })).status, 401, 'logged-out token must not refresh');
});

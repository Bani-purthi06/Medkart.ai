import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { dbPool, getLatestPriceTime, getPricesByMedicineId, setPlatformActive } from '@medcompare/persistence-service';
import { listEnabledConnectors, registerConnector } from '../../services/fetch-service/src/connectors/registry';
import { refreshPricesWith } from '../../services/fetch-service/src/scheduler/refresh';
import { replacePlatformPrice } from '@medcompare/persistence-service';

// Uses the local database only. A fake connector replaces the real 1mg one, so no website is ever contacted.
const MEDICINE_ID = 1;
let snapshot: Record<string, unknown>[] = [];
const startedAt = new Date();

before(async () => {
  snapshot = (await dbPool.query('SELECT * FROM prices WHERE medicine_id = $1', [MEDICINE_ID])).rows;
  assert.ok(snapshot.length > 0, 'seed data missing: run db/postgres/seeds.sql');
});

after(async () => {
  await setPlatformActive('netmeds', true);
  await dbPool.query('DELETE FROM prices WHERE medicine_id = $1', [MEDICINE_ID]);
  for (const row of snapshot) {
    await dbPool.query(
      `INSERT INTO prices (medicine_id, platform_id, mrp, selling_price, pack_size, currency, fetched_at, source_url, delivery_eta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [row.medicine_id, row.platform_id, row.mrp, row.selling_price, row.pack_size, row.currency, row.fetched_at, row.source_url, row.delivery_eta]
    );
  }
  // Remove the history points created by the test prices, including those from restoring them.
  await dbPool.query('DELETE FROM price_history WHERE medicine_id = $1 AND (recorded_at >= $2 OR selling_price IN (77, 41))', [MEDICINE_ID, startedAt]);
  await dbPool.end();
});

test('registry: a platform switched off in the database is skipped, with no restart', async () => {
  assert.equal((await listEnabledConnectors()).length, 5);
  await setPlatformActive('netmeds', false);
  const slugs = (await listEnabledConnectors()).map((e) => e.connector.slug);
  assert.equal(slugs.length, 4);
  assert.ok(!slugs.includes('netmeds'));
  await setPlatformActive('netmeds', true);
  assert.equal((await listEnabledConnectors()).length, 5);
});

test('replacePlatformPrice: keeps exactly one current price per medicine and platform', async () => {
  const platformId = Number(snapshot[0].platform_id);
  await replacePlatformPrice({ medicineId: MEDICINE_ID, platformId, mrp: 99, sellingPrice: 77, packSize: 'a different pack' });
  const rows = (await getPricesByMedicineId(MEDICINE_ID)).filter((p) => p.platformId === platformId);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].sellingPrice, 77);
});

test('refresh: a fake connector updates the stored price and freshness time', async () => {
  const before = await getLatestPriceTime(MEDICINE_ID);
  registerConnector({
    slug: '1mg',
    search: async () => [{ productName: 'Metformin 500mg Tablets', sellingPrice: 41, mrp: 60, packSize: '10 tablets', deliveryEta: 'Tomorrow', sourceUrl: 'https://example.test/m' }]
  });
  const enabled = (await listEnabledConnectors()).filter((e) => e.connector.slug === '1mg');
  assert.equal(enabled.length, 1);

  const outcomes = await refreshPricesWith(
    { enabled: async () => enabled, save: replacePlatformPrice, timeoutMs: 1000 },
    { id: MEDICINE_ID, medicineName: 'Metformin 500 Tablet', brandName: 'Glycomet 500' }
  );
  assert.equal(outcomes[0].status, 'updated');

  const stored = (await getPricesByMedicineId(MEDICINE_ID)).find((p) => p.platformId === enabled[0].platformId);
  assert.equal(stored?.sellingPrice, 41);
  assert.equal(stored?.mrp, 60);
  assert.equal(stored?.deliveryEta, 'Tomorrow');
  assert.ok((await getLatestPriceTime(MEDICINE_ID))!.getTime() >= before!.getTime());
});

// Ranking signals, analytics maths, notification delivery, metrics and file checks.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { parseCsv } from '../../scripts/db/reference-data';
import { startAlertScheduler } from '../../services/alerts-service/src/index';
import { clickSavings, conversionRate } from '../../services/analytics-service/src/index';
import { looksLikeImage } from '../../services/api-gateway/src/routes/prescription.routes';
import { renderMetrics, recordRequest } from '../../services/observability-service/src/index';
import { computeRankScore, deliveryDays } from '../../services/ranking-service/src/index';

test('ranking: delivery time and stock count', () => {
  assert.equal(deliveryDays('Today'), 0);
  assert.equal(deliveryDays('Tomorrow'), 1);
  assert.equal(deliveryDays('2-3 days'), 3);
  assert.equal(deliveryDays('soon'), null);
  const base = { price: 50, cheapestPrice: 50 };
  assert.ok(computeRankScore({ ...base, deliveryEta: '5 days' }) < computeRankScore({ ...base, deliveryEta: 'Today' }));
  assert.ok(computeRankScore({ ...base, inStock: false }) < 50);
});

test('analytics: savings and conversion rate', () => {
  assert.equal(clickSavings(47, [47, 52, 50]), 5);
  assert.equal(clickSavings(52, [47, 52]), 0);
  assert.equal(clickSavings(47, []), 0);
  assert.equal(conversionRate(1, 3), 33.3);
  assert.equal(conversionRate(5, 0), 0);
});

test('scheduler: runs on start and on a timer, never overlapping, and survives errors', async () => {
  let runs = 0;
  let active = 0;
  let overlapped = false;
  const stop = startAlertScheduler(15, async () => {
    runs++;
    if (++active > 1) overlapped = true;
    await new Promise((r) => setTimeout(r, 40));
    active--;
    if (runs === 1) throw new Error('first run fails');
  });
  await new Promise((r) => setTimeout(r, 180));
  stop();
  assert.ok(runs >= 2, `ran ${runs} times`);
  assert.equal(overlapped, false);
});

test('metrics are rendered in Prometheus format', () => {
  recordRequest('GET', '/api/v1/medicines/:id', 200, 0.2);
  assert.match(renderMetrics(), /http_request_duration_seconds_count\{method="GET",route="\/api\/v1\/medicines\/:id",status="200"\} 1/);
});

test('uploads are checked by content, not by declared type', () => {
  assert.equal(looksLikeImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(looksLikeImage(Buffer.from('<svg onload=alert(1)>')), false);
});

test('CSV parser handles quotes, commas and blank lines', () => {
  assert.deepEqual(parseCsv('a,b\r\n"x, y","say ""hi"""\n\n1,\n'), [{ a: 'x, y', b: 'say "hi"' }, { a: '1', b: '' }]);
});

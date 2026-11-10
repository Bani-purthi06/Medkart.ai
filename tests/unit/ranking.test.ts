import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { PlatformPrice } from '../../services/normalization-output-service/src/index';
import { computeRankScore, rankPrices } from '../../services/ranking-service/src/index';

const now = new Date('2026-11-10T12:00:00Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
const row = (slug: string, sellingPrice: number, updatedHoursAgo: number): PlatformPrice => ({
  platform: { id: slug.length, name: slug, slug },
  mrp: 100,
  sellingPrice,
  discountPct: 0,
  priceUpdatedAt: hoursAgo(updatedHoursAgo),
  isCheapest: false
});

test('computeRankScore: cheapest and fresh scores 100; penalties are bounded', () => {
  assert.equal(computeRankScore({ price: 50, cheapestPrice: 50 }), 100);
  assert.equal(computeRankScore({ price: 100, cheapestPrice: 50 }), 70);
  assert.equal(computeRankScore({ price: 500, cheapestPrice: 50 }), 70, 'price penalty caps at 30');
  assert.equal(computeRankScore({ price: 50, cheapestPrice: 50, anomalyScore: 100 }), 80);
  assert.equal(computeRankScore({ price: 50, cheapestPrice: 50, priceAgeHours: 12 }), 100, 'fresh for a day');
  assert.equal(computeRankScore({ price: 50, cheapestPrice: 50, priceAgeHours: 72 }), 90);
  assert.equal(computeRankScore({ price: 50, cheapestPrice: 50, priceAgeHours: 1000 }), 90);
});

test('rankPrices: cheaper first, but a very stale cheap price drops below a fresh one', () => {
  const ranked = rankPrices([row('a', 52, 1), row('b', 49, 1), row('c', 50, 1)], { now });
  assert.deepEqual(ranked.map((r) => r.platform.slug), ['b', 'c', 'a']);

  const stale = rankPrices([row('fresh', 51, 1), row('stale', 50, 200)], { now });
  assert.deepEqual(stale.map((r) => r.platform.slug), ['fresh', 'stale']);
  assert.ok(stale.every((r) => typeof r.rankScore === 'number'));
});

test('rankPrices: anomaly scores push a suspicious price down', () => {
  const ranked = rankPrices([row('ok', 51, 1), row('odd', 50, 1)], { now, anomalyScores: { odd: 90 } });
  assert.deepEqual(ranked.map((r) => r.platform.slug), ['ok', 'odd']);
  assert.deepEqual(rankPrices([], { now }), []);
});

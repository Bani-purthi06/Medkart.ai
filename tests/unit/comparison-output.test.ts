import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rxStatusOf } from '../../services/catalog-kb-service/src/index';
import { assertComparison, buildComparison } from '../../services/normalization-output-service/src/index';

const medicine = { id: 1, medicineName: 'Metformin 500 Tablet', brandName: 'Glycomet 500', isRxOnly: true };
const platforms = [
  { id: 1, platformName: 'Tata 1mg', platformSlug: '1mg', isActive: true },
  { id: 2, platformName: 'PharmEasy', platformSlug: 'pharmeasy', isActive: true },
  { id: 3, platformName: 'Netmeds', platformSlug: 'netmeds', isActive: false }
];
const price = (platformId: number, mrp: number, sellingPrice: number) => ({ id: platformId, medicineId: 1, platformId, mrp, sellingPrice });

test('buildComparison: sorts cheapest first, flags it, computes discount and savings', () => {
  const result = buildComparison({
    medicine,
    salts: ['Metformin Hydrochloride'],
    rxStatus: 'rx_required',
    prices: [price(1, 68, 52), price(2, 70, 49)],
    platforms
  });
  assert.deepEqual(result.prices.map((p) => p.platform.slug), ['pharmeasy', '1mg']);
  assert.deepEqual(result.prices.map((p) => p.isCheapest), [true, false]);
  assert.equal(result.prices[0].discountPct, 30);
  assert.equal(result.savingsVsHighest, 3);
  assert.equal(result.medicine.rxRequired, true);
  assert.doesNotThrow(() => assertComparison(result));
});

test('buildComparison: prices from disabled platforms are left out', () => {
  const result = buildComparison({ medicine, salts: [], rxStatus: 'rx_required', prices: [price(1, 68, 52), price(3, 60, 40)], platforms });
  assert.deepEqual(result.prices.map((p) => p.platform.slug), ['1mg']);
});

test('buildComparison: no prices gives an empty, valid result', () => {
  const result = buildComparison({ medicine, salts: [], rxStatus: 'otc', prices: [], platforms });
  assert.equal(result.prices.length, 0);
  assert.equal(result.savingsVsHighest, 0);
  assert.equal(result.medicine.rxRequired, false);
});

test('rxStatusOf: only an explicit OTC flag is OTC', () => {
  assert.equal(rxStatusOf({ isRxOnly: false }), 'otc');
  assert.equal(rxStatusOf({ isRxOnly: true }), 'rx_required');
  assert.equal(rxStatusOf({}), 'rx_required');
});

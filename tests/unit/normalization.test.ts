import assert from 'node:assert/strict';
import { test } from 'node:test';

import { canonicalize, resolveMedicineFrom } from '../../services/normalization-service/src/index';

const candidates = [
  { medicineId: 10, text: 'Paracetamol 650 Tablet' },
  { medicineId: 10, text: 'Dolo 650' },
  { medicineId: 10, text: 'Acetaminophen 650 Tablet' },
  { medicineId: 20, text: 'Paracetamol 500 Tablet' },
  { medicineId: 20, text: 'Dolo 500' },
  { medicineId: 1, text: 'Metformin 500 Tablet' },
  { medicineId: 1, text: 'Glycomet 500' },
  { medicineId: 7, text: 'Pantoprazole 40 Tablet' },
  { medicineId: 7, text: 'Pantocid 40' }
];

test('canonicalize: units, plurals, punctuation and case', () => {
  assert.equal(canonicalize('Paracetamol 650mg Tablets'), 'paracetamol 650 tablet');
  assert.equal(canonicalize('  DOLO-650  '), 'dolo 650');
  assert.equal(canonicalize('Amlodipine 2.5 mg'), 'amlodipine 2.5');
});

test('resolve: exact brand name and unit/plural variants match with high confidence', () => {
  const exact = resolveMedicineFrom('Dolo 650', candidates);
  assert.equal(exact.medicineId, 10);
  assert.equal(exact.status, 'matched');
  assert.equal(resolveMedicineFrom('paracetamol 650mg tablets', candidates).medicineId, 10);
  assert.equal(resolveMedicineFrom('acetaminophen 650', candidates).medicineId, 10);
});

test('resolve: a misspelling still finds the right medicine', () => {
  const result = resolveMedicineFrom('metformim 500', candidates);
  assert.equal(result.medicineId, 1);
  assert.notEqual(result.status, 'no_match');
});

test('resolve: different medicines resolve to different ids', () => {
  const ids = ['Dolo 500', 'Glycomet 500', 'Pantocid 40'].map((q) => resolveMedicineFrom(q, candidates).medicineId);
  assert.deepEqual(ids, [20, 1, 7]);
});

test('resolve: a bare salt name is ambiguous and reports the alternatives', () => {
  const result = resolveMedicineFrom('paracetamol', candidates);
  assert.ok([10, 20].includes(result.medicineId as number));
  assert.ok(result.alternatives.length >= 1, 'should list the other strength');
});

test('resolve: gibberish is no_match, with no medicine id', () => {
  const result = resolveMedicineFrom('qzxvwk', candidates);
  assert.equal(result.status, 'no_match');
  assert.equal(result.medicineId, null);
});

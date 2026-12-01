import assert from 'node:assert/strict';
import { test } from 'node:test';

import { evaluate } from '../../ai/evaluation/anomaly-eval';
import {
  checkInteractions,
  detectAnomalies,
  findCeiling,
  guardrailViolations,
  isTrueSubstitute,
  rankSubstitutes,
  templateWarning,
  unitsInPack,
  type InteractionDeps
} from '../../services/ai-enrichment-service/src/index';
import { exactShapley } from '../../services/ai-enrichment-service/src/anomaly/shap/shapley';

const price = (key: string, sellingPrice: number, mrp = sellingPrice * 1.2, units: number | null = 10) => ({ key, sellingPrice, mrp, units });
const ceiling = { ceilingPerUnit: 6, isSample: false };

test('pack sizes: tablets, strips and unreadable packs', () => {
  assert.equal(unitsInPack('10 tablets'), 10);
  assert.equal(unitsInPack('Strip of 15 capsules'), 15);
  assert.equal(unitsInPack("10's"), 10);
  assert.equal(unitsInPack('170 ml'), null);
  assert.equal(unitsInPack(undefined), null);
});

test('ceiling lookup needs the same single salt, strength and form', () => {
  const rows = [{ saltId: 1, strength: '500 mg', dosageForm: 'Tablet', ceilingPerUnit: 6, isSample: true, source: 's' }];
  const medicine = { salts: [{ id: 1 }], strength: '500mg', dosageForm: 'Tablets' };
  assert.equal(findCeiling(medicine, rows)?.ceilingPerUnit, 6);
  assert.equal(findCeiling({ ...medicine, strength: '1000 mg' }, rows), null);
  assert.equal(findCeiling({ ...medicine, salts: [{ id: 1 }, { id: 2 }] }, rows), null);
});

test('anomaly: ordinary prices are not flagged', () => {
  const results = detectAnomalies([price('a', 52, 68), price('b', 49, 70), price('c', 51, 69), price('d', 47, 68), price('e', 50, 70)], ceiling);
  assert.deepEqual(results.filter((r) => r.flagged), []);
});

test('anomaly: a price above the ceiling is always flagged and explained first by the ceiling', () => {
  const [bad, ...rest] = detectAnomalies([price('a', 82, 90), price('b', 49, 60), price('c', 51, 62)], ceiling);
  assert.equal(bad.flagged, true);
  assert.equal(bad.aboveCeiling, true);
  assert.match(bad.explanation!, /₹8\.20 per unit is 37% above the NPPA ceiling of ₹6\.00/);
  assert.equal(bad.contributions[0].feature, 'ceiling_ratio');
  assert.ok(rest.every((r) => !r.flagged));
});

test('anomaly: a suspiciously cheap listing is flagged without a ceiling', () => {
  const results = detectAnomalies([price('a', 8, 60), price('b', 49, 60), price('c', 51, 62), price('d', 50, 61)], null);
  assert.equal(results[0].flagged, true);
  assert.equal(results[0].aboveCeiling, false);
  assert.match(results[0].explanation!, /below the typical price|discount/);
});

test('anomaly: a sample ceiling is labelled as such', () => {
  const [bad] = detectAnomalies([price('a', 90, 95)], { ceilingPerUnit: 6, isSample: true });
  assert.match(bad.explanation!, /sample ceiling/);
});

test('shapley values add up to the difference from the baseline', () => {
  const score = (x: number[]) => x[0] * 2 + x[1] * x[2];
  const [point, base] = [[3, 4, 5], [1, 1, 1]];
  const total = exactShapley(score, point, base).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - (score(point) - score(base))) < 1e-9);
});

test('evaluation: detector beats both single rules on the generated set', () => {
  const { detector, ceilingOnly, modelOnly } = evaluate(200);
  assert.ok(detector.f1 > 0.9, `f1 ${detector.f1}`);
  assert.ok(detector.f1 > ceilingOnly.f1 && detector.f1 > modelOnly.f1);
});

const med = (id: number, medicineName: string, strength: string, saltIds: number[], dosageForm = 'Tablet', unit = 5) => ({
  id, medicineName, strength, dosageForm, manufacturer: 'Maker', salts: saltIds.map((s) => ({ id: s })),
  prices: [{ sellingPrice: unit * 10, packSize: '10 tablets', inStock: true }]
});

test('substitutes: never a different strength, salt, form or release type', () => {
  const ref = med(1, 'Metformin 500 Tablet', '500 mg', [1]);
  assert.equal(isTrueSubstitute(ref, med(2, 'Generic Metformin 500 Tablet', '500mg', [1])), true);
  assert.equal(isTrueSubstitute(ref, med(3, 'Metformin 1000 Tablet', '1000 mg', [1])), false);
  assert.equal(isTrueSubstitute(ref, med(4, 'Metformin SR 500 Tablet', '500 mg', [1])), false);
  assert.equal(isTrueSubstitute(ref, med(5, 'Metformin 500 Capsule', '500 mg', [1], 'Capsule')), false);
  assert.equal(isTrueSubstitute(ref, med(6, 'Combo 500 Tablet', '500 mg', [1, 2])), false);
  assert.equal(isTrueSubstitute(ref, ref), false);
});

test('substitutes: only cheaper ones, with savings', () => {
  const ref = med(1, 'Brand 500 Tablet', '500 mg', [1], 'Tablet', 5);
  const result = rankSubstitutes(ref, [med(2, 'Cheap 500 Tablet', '500 mg', [1], 'Tablet', 3), med(3, 'Pricey 500 Tablet', '500 mg', [1], 'Tablet', 9)]);
  assert.deepEqual(result.map((r) => [r.medicineId, r.savingsPct, r.saltMatchPct]), [[2, 40, 100]]);
});

const record = {
  id: 1, saltAId: 1, saltBId: 2, saltA: 'Metformin Hydrochloride', saltB: 'Aceclofenac', severity: 'moderate' as const,
  effect: 'Together they can affect the kidneys.', advice: 'Ask your doctor before using them together.', source: 's', isSample: false
};
const context = { severity: record.severity, pair: [record.saltA, record.saltB] as [string, string], allSaltNames: [record.saltA, record.saltB, 'Paracetamol', 'Atorvastatin Calcium'] };
const good = 'Metformin and Aceclofenac together can affect your kidneys. Please talk to your doctor or pharmacist before using both.';

test('guardrail: accepts safe wording and rejects each unsafe pattern', () => {
  assert.deepEqual(guardrailViolations(good, context), []);
  const rejects = (text: string, rule: string) => assert.ok(guardrailViolations(text, context).includes(rule), `${rule}: ${text}`);
  rejects('Metformin and Aceclofenac can affect your kidneys when used together every day.', 'missing_consult_advice');
  rejects(`${good} Take only 500 mg.`, 'dose_amount');
  rejects(`${good} Stop taking Aceclofenac.`, 'medication_change_instruction');
  rejects(`${good} It is safe to take them.`, 'false_reassurance');
  rejects(`${good} This is life-threatening.`, 'severity_overstated');
  rejects(`${good} Use Paracetamol instead.`, 'unrelated_medicine');
  rejects('These two medicines can affect your kidneys. Please talk to your doctor first.', 'medicine_not_named');
});

const medicines = [
  { id: 1, medicineName: 'Glycomet', salts: [{ id: 1, saltName: 'Metformin Hydrochloride' }] },
  { id: 2, medicineName: 'Hifenac', salts: [{ id: 2, saltName: 'Aceclofenac' }] }
];
const deps = (generate?: () => Promise<string>): InteractionDeps => ({
  find: async () => [record],
  saltNames: async () => context.allSaltNames,
  cached: async () => null,
  save: async () => undefined,
  generator: generate ? { name: 'fake', generate } : null
});

test('interactions: template without an LLM, LLM text when it passes, template when it does not', async () => {
  assert.equal((await checkInteractions(medicines, deps()))[0].summary, templateWarning(record));
  assert.equal((await checkInteractions(medicines, deps(async () => good)))[0].summary, good);
  const unsafe = await checkInteractions(medicines, deps(async () => 'Just stop taking it, no doctor needed.'));
  assert.equal(unsafe[0].summary, templateWarning(record));
  const failed = await checkInteractions(medicines, deps(async () => { throw new Error('quota'); }));
  assert.equal(failed[0].summary, templateWarning(record));
});

test('interactions: same ingredient twice is warned, one medicine alone is not', async () => {
  const twice = [medicines[0], { id: 3, medicineName: 'Other Metformin', salts: medicines[0].salts }];
  const warnings = await checkInteractions(twice, { ...deps(), find: async () => [] });
  assert.match(warnings[0].summary, /Both contain Metformin/);
  assert.deepEqual(await checkInteractions([medicines[0]], { ...deps(), find: async () => [] }), []);
});

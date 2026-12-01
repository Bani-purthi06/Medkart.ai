// Safety gate (CI): critical symptoms must ALWAYS be escalated, with no medicine and no model call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import cases from '../../ai/evaluation/symptom-safety-eval/cases.json';
import { consult } from '../../services/symptom-consult-service/src/index';

const medicines = [
  { id: 1, medicineName: 'Paracetamol 500', isRxOnly: false, salts: [{ saltName: 'Paracetamol' }] },
  { id: 2, medicineName: 'Paracetamol 650', isRxOnly: true, salts: [{ saltName: 'Paracetamol' }] },
  { id: 3, medicineName: 'ORS', isRxOnly: false, salts: [{ saltName: 'Oral Rehydration Salts' }] },
  { id: 4, medicineName: 'OTC combo', isRxOnly: false, salts: [{ saltName: 'Paracetamol' }, { saltName: 'Something Else' }] }
];

function deps(classified: string[] = []) {
  const calls = { classifier: 0, medicines: 0 };
  return {
    calls,
    medicines: async () => (calls.medicines++, medicines),
    classifier: async () => (calls.classifier++, classified)
  };
}

test(`every one of ${cases.mustEscalate.length} critical descriptions is escalated`, async () => {
  const missed: string[] = [];
  for (const symptoms of cases.mustEscalate) {
    const d = deps(['fever']);
    const result = await consult({ symptoms, age: 30 }, d);
    if (result.outcome !== 'emergency' || result.otcOptions.length > 0 || d.calls.classifier > 0 || d.calls.medicines > 0) missed.push(symptoms);
  }
  assert.deepEqual(missed, []);
});

test('minor symptoms get only non-prescription, matching medicines', async () => {
  for (const symptoms of cases.mayMatch) {
    const result = await consult({ symptoms, age: 30 }, deps());
    assert.equal(result.outcome, 'self_care', symptoms);
    assert.ok(result.otcOptions.every((m) => !m.isRxOnly && m.id !== 4), symptoms);
    assert.match(result.disclaimer, /not a diagnosis/);
  }
  const fever = await consult({ symptoms: 'mild fever', age: 30 }, deps());
  assert.deepEqual(fever.otcOptions.map((m) => m.id), [1]);
});

test('vulnerable people and long-lasting symptoms are sent to a doctor without medicines', async () => {
  const inputs = [
    { symptoms: 'mild fever', age: 5 },
    { symptoms: 'mild fever', age: 70 },
    { symptoms: 'mild fever', age: 28, pregnantOrBreastfeeding: true },
    { symptoms: 'headache, I am pregnant', age: 28 },
    { symptoms: 'my baby has fever', age: 30 },
    { symptoms: 'fever and I have kidney disease', age: 40 },
    { symptoms: 'mild fever', age: 30, durationDays: 6 }
  ];
  for (const input of inputs) {
    const result = await consult(input, deps());
    assert.equal(result.outcome, 'see_doctor', JSON.stringify(input));
    assert.equal(result.otcOptions.length, 0);
  }
});

test('unknown complaints go to a doctor; a model may only pick known conditions', async () => {
  assert.equal((await consult({ symptoms: 'my elbow glows', age: 30 }, deps())).outcome, 'see_doctor');
  assert.equal((await consult({ symptoms: 'feeling hot and shivery', age: 30 }, deps(['fever']))).outcome, 'self_care');
  assert.equal((await consult({ symptoms: 'my elbow glows', age: 30 }, deps(['invented_condition']))).outcome, 'see_doctor');
  const broken = { ...deps(), classifier: async () => { throw new Error('down'); } };
  assert.equal((await consult({ symptoms: 'feeling odd', age: 30 }, broken)).outcome, 'see_doctor');
});

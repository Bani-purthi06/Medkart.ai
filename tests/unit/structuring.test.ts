import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanOcrText } from '../../services/ocr-service/src/postprocess/clean-text';
import { guardStructured } from '../../services/prescription-structuring-service/src/guards/validate';
import { parseLine, structurePrescription } from '../../services/prescription-structuring-service/src/index';

test('parse: tablet with 1-0-1 dose, duration and food instruction', () => {
  const item = parseLine('1. Tab Dolo 650mg 1-0-1 x 5 days after food', 1)!;
  assert.equal(item.form, 'tablet');
  assert.equal(item.drugName, 'Dolo 650mg');
  assert.equal(item.strength, '650 mg');
  assert.deepEqual(item.dose, { morning: 1, afternoon: 0, night: 1 });
  assert.equal(item.timesPerDay, 2);
  assert.equal(item.durationDays, 5);
  assert.equal(item.instructions, 'after_food');
  assert.equal(item.frequencyText, '1-0-1');
  assert.equal(item.confidence, 1);
});

test('parse: OD / TDS abbreviations, weeks, before food', () => {
  const pantocid = parseLine('2. Tab Pantocid 40 OD before breakfast for 2 weeks', 2)!;
  assert.equal(pantocid.drugName, 'Pantocid 40');
  assert.equal(pantocid.timesPerDay, 1);
  assert.equal(pantocid.durationDays, 14);
  assert.equal(pantocid.instructions, 'before_food');
  assert.equal(pantocid.strength, undefined);

  const novamox = parseLine('3) Cap Novamox 500 TDS x 7 days', 3)!;
  assert.equal(novamox.form, 'capsule');
  assert.equal(novamox.drugName, 'Novamox 500');
  assert.equal(novamox.timesPerDay, 3);
  assert.equal(novamox.durationDays, 7);
});

test('parse: half doses, bedtime, months, as-needed', () => {
  const syrup = parseLine('Syp Cetzine 5ml 1/2-0-1/2 x 3 days', 1)!;
  assert.equal(syrup.form, 'syrup');
  assert.deepEqual(syrup.dose, { morning: 0.5, afternoon: 0, night: 0.5 });
  assert.equal(syrup.timesPerDay, 2);
  assert.equal(syrup.strength, '5 ml');

  const montair = parseLine('Tab Montair 10 HS x 1 month', 1)!;
  assert.equal(montair.drugName, 'Montair 10');
  assert.equal(montair.timesPerDay, 1);
  assert.equal(montair.instructions, 'at_bedtime');
  assert.equal(montair.durationDays, 30);

  const sos = parseLine('Tab Dolo 650 SOS', 1)!;
  assert.equal(sos.asNeeded, true);
  assert.equal(sos.timesPerDay, undefined);
  assert.equal(sos.drugName, 'Dolo 650');
});

test('parse: no form prefix still works when strength and frequency are present', () => {
  const item = parseLine('Rx: Metformin 500mg BD', 1)!;
  assert.equal(item.drugName, 'Metformin 500mg');
  assert.equal(item.timesPerDay, 2);
  assert.equal(item.form, undefined);
});

test('parse: header lines are not medicines', () => {
  for (const line of ['Dr. A. Sharma, MBBS', 'Date: 12/05/2026', 'Rx', 'Patient: Ravi, 45 yrs', 'Follow up after 2 weeks']) {
    assert.equal(parseLine(line, 1), null, line);
  }
});

test('structurePrescription: whole prescription splits into items and unparsed lines', async () => {
  const result = await structurePrescription(
    'Dr. A. Sharma, MBBS\nDate: 12/05/2026\nRx\n1. Tab Dolo 650mg 1-0-1 x 5 days after food\n\n2. Tab Pantocid 40 OD before breakfast for 2 weeks\n3. Cap Novamox 500 TDS x 7 days'
  );
  assert.equal(result.method, 'rule_based');
  assert.deepEqual(result.items.map((i) => i.drugName), ['Dolo 650mg', 'Pantocid 40', 'Novamox 500']);
  assert.deepEqual(result.unparsedLines, ['Dr. A. Sharma, MBBS', 'Date: 12/05/2026', 'Rx']);
});

test('guard: an impossible item is moved to unparsed instead of being trusted', () => {
  const good = parseLine('Tab Dolo 650 1-0-1', 1)!;
  const bad = { ...good, lineNo: 2, rawLine: 'Tab X 9-9-9', dose: { morning: 9, afternoon: 9, night: 9 } };
  const result = guardStructured({ method: 'llm', items: [good, bad], unparsedLines: [] });
  assert.equal(result.items.length, 1);
  assert.deepEqual(result.unparsedLines, ['Tab X 9-9-9']);
});

test('cleanOcrText: whitespace, blank lines and units', () => {
  assert.equal(cleanOcrText('  Dolo 650 mg   1-0-1 \r\n\r\n\r\n\r\nNext'), 'Dolo 650mg 1-0-1\n\nNext');
});

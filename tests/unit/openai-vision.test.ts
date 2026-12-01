import assert from 'node:assert/strict';
import { test } from 'node:test';

import { geminiVisionStructurer, openAiVisionStructurer, type ChatCreate } from '../../services/prescription-structuring-service/src/index';

// A fake OpenAI client: no network, no API key, no cost.
function fakeClient(answer: { content?: string | null; refusal?: string | null }) {
  const calls: Record<string, any>[] = [];
  const create: ChatCreate = async (body) => {
    calls.push(body);
    return { choices: [{ message: { content: answer.content ?? null, refusal: answer.refusal ?? null } }] };
  };
  return { create, calls };
}

const item = (overrides: Record<string, unknown>) => ({
  rawLine: 'Tab Dolo 650 1-0-1 x 5 days',
  drugName: 'Dolo 650',
  form: 'tablet',
  strength: null,
  dose: { morning: 1, afternoon: 0, night: 1 },
  timesPerDay: 2,
  asNeeded: false,
  frequencyText: '1-0-1',
  durationDays: 5,
  instructions: null,
  confidence: 0.9,
  ...overrides
});

test('openai: sends the image with a strict JSON schema and maps the answer', async () => {
  const answer = {
    transcription: ['Dr. R. Mehta', 'Tab Dolo 650 1-0-1 x 5 days', 'Cap Novamox 500 TDS x 7 days'],
    items: [item({}), item({ rawLine: 'Cap Novamox 500 TDS x 7 days', drugName: 'Novamox 500', form: 'capsule', dose: null, timesPerDay: 3, frequencyText: 'TDS', durationDays: 7, confidence: 0.7 })]
  };
  const { create, calls } = fakeClient({ content: JSON.stringify(answer) });
  const reading = await openAiVisionStructurer({ model: 'test-model', create }).structureImage(Buffer.from('png-bytes'), 'image/png');

  assert.equal(calls[0].model, 'test-model');
  assert.equal(calls[0].response_format.json_schema.strict, true);
  assert.equal(calls[0].messages[1].content[1].image_url.url, `data:image/png;base64,${Buffer.from('png-bytes').toString('base64')}`);

  assert.equal(reading.provider, 'openai:test-model');
  assert.equal(reading.result.method, 'llm');
  assert.deepEqual(reading.result.items.map((i) => [i.lineNo, i.drugName, i.strength, i.dose ?? null]), [
    [2, 'Dolo 650', undefined, { morning: 1, afternoon: 0, night: 1 }],
    [3, 'Novamox 500', undefined, null]
  ]);
  assert.deepEqual(reading.result.unparsedLines, ['Dr. R. Mehta']);
  assert.equal(reading.confidence, 80);
  assert.equal(reading.transcription, answer.transcription.join('\n'));
});

test('gemini: reuses the same request and labels results with its own name', async () => {
  const { create, calls } = fakeClient({ content: JSON.stringify({ transcription: [], items: [] }) });
  const reading = await geminiVisionStructurer({ model: 'test-model', create }).structureImage(Buffer.from('x'), 'image/png');
  assert.equal(calls[0].model, 'test-model');
  assert.equal(reading.provider, 'gemini:test-model');
});

test('openai: implausible items are set aside by the guard, not trusted', async () => {
  const answer = { transcription: ['Tab X 12 times a day'], items: [item({ rawLine: 'Tab X 12 times a day', drugName: 'X tablet', timesPerDay: 12 })] };
  const reading = await openAiVisionStructurer({ create: fakeClient({ content: JSON.stringify(answer) }).create }).structureImage(Buffer.from('x'), 'image/jpeg');
  assert.equal(reading.result.items.length, 0);
  assert.deepEqual(reading.result.unparsedLines, ['Tab X 12 times a day']);
  assert.equal(reading.confidence, null);
});

test('openai: refusals, empty answers and broken JSON are errors (so the caller falls back)', async () => {
  const run = (answer: { content?: string | null; refusal?: string | null }) =>
    openAiVisionStructurer({ create: fakeClient(answer).create }).structureImage(Buffer.from('x'), 'image/png');
  await assert.rejects(run({ refusal: 'cannot help' }), /refused/);
  await assert.rejects(run({ content: null }), /empty/);
  await assert.rejects(run({ content: '{not json' }), /invalid JSON/);
});

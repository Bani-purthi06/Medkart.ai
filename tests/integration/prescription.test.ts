import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { redisClient } from '@medcompare/cache-service';
import { createPrescription, dbPool, failStuckPrescriptions, getPrescriptionForUser } from '@medcompare/persistence-service';
import { readPrescriptionImage } from '@medcompare/ocr-service';
import { structurePrescription, type ImageStructurer } from '@medcompare/prescription-structuring-service';
import { createApp } from '../../services/api-gateway/src/index';
import { processPrescription } from '../../services/api-gateway/src/orchestrators/prescription-pipeline';

// Never call the real OpenAI or Gemini APIs from tests; without a key the pipeline uses Tesseract + rules.
delete process.env.OPENAI_API_KEY;
delete process.env.GEMINI_API_KEY;

const image = readFileSync(path.join(__dirname, '../fixtures/prescription-sample.png'));
let server: Server;
let base: string;
const users: Record<'owner' | 'other', { token: string; id: number }> = { owner: { token: '', id: 0 }, other: { token: '', id: 0 } };

async function register(label: string) {
  const response = await fetch(`${base}/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `rx-test-${label}-${Date.now()}@example.test`, password: 'Sup3rSecret99' })
  });
  const body = (await response.json()) as any;
  return { token: body.tokens.accessToken as string, id: body.user.id as number };
}

function upload(token: string | null, file?: { bytes: Buffer; type: string; name: string }) {
  const form = new FormData();
  if (file) form.append('image', new Blob([new Uint8Array(file.bytes)], { type: file.type }), file.name);
  return fetch(`${base}/prescriptions`, { method: 'POST', body: form, headers: token ? { authorization: `Bearer ${token}` } : {} });
}

const get = (p: string, token: string) => fetch(base + p, { headers: { authorization: `Bearer ${token}` } });

async function waitUntilDone(id: number, token: string, timeoutMs = 90_000): Promise<string> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const { status } = (await (await get(`/prescriptions/${id}/status`, token)).json()) as any;
    if (status === 'normalized' || status === 'failed') return status;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('prescription did not finish in time');
}

const tesseractDeps = (imageStructurer: ImageStructurer | null) => ({
  imageStructurer,
  ocr: (img: Buffer) => readPrescriptionImage(img),
  structureText: (text: string) => structurePrescription(text)
});

before(async () => {
  server = createApp().listen(0) as unknown as Server;
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api/v1`;
  users.owner = await register('owner');
  users.other = await register('other');
});

after(async () => {
  await dbPool.query('DELETE FROM users WHERE email LIKE $1', ['rx-test-%@example.test']);
  server.close();
  await dbPool.end();
  if (redisClient.isOpen) await redisClient.quit();
});

let prescriptionId = 0;

test('upload returns at once; background OCR -> parse -> match finishes', { timeout: 120_000 }, async () => {
  const response = await upload(users.owner.token, { bytes: image, type: 'image/png', name: 'rx.png' });
  const accepted = (await response.json()) as any;
  assert.equal(response.status, 202, JSON.stringify(accepted));
  assert.equal(accepted.status, 'uploaded');
  assert.equal(accepted.statusUrl, `/api/v1/prescriptions/${accepted.id}/status`);
  prescriptionId = accepted.id;

  assert.equal(await waitUntilDone(prescriptionId, users.owner.token), 'normalized');
  const body = (await (await get(`/prescriptions/${prescriptionId}`, users.owner.token)).json()) as any;
  assert.equal(body.ocr.provider, 'tesseract');
  assert.ok(body.ocr.confidence > 50, `OCR confidence ${body.ocr.confidence}`);

  const byMedicine = Object.fromEntries(body.items.map((i: any) => [i.match.medicineName, i]));
  assert.deepEqual(Object.keys(byMedicine).sort(), ['Amoxicillin 500 Capsule', 'Pantoprazole 40 Tablet', 'Paracetamol 650 Tablet']);
  const dolo = byMedicine['Paracetamol 650 Tablet'];
  assert.deepEqual(dolo.dose, { morning: 1, afternoon: 0, night: 1 });
  assert.equal(dolo.durationDays, 5);
  assert.equal(dolo.instructions, 'after_food');
  assert.equal(byMedicine['Pantoprazole 40 Tablet'].durationDays, 14);
  assert.equal(byMedicine['Amoxicillin 500 Capsule'].timesPerDay, 3);
  assert.ok(body.unparsedLines.some((l: string) => l.includes('Sharma')));
});

test('read back: owner sees it, another user gets 404', async () => {
  assert.ok(prescriptionId > 0);
  assert.equal((await get(`/prescriptions/${prescriptionId}`, users.owner.token)).status, 200);
  assert.equal((await get(`/prescriptions/${prescriptionId}`, users.other.token)).status, 404);
  assert.equal((await get(`/prescriptions/${prescriptionId}/status`, users.other.token)).status, 404);
  assert.equal((await get('/prescriptions/not-a-number', users.owner.token)).status, 404);
});

test('upload validation: login, missing file, wrong type, too large', async () => {
  assert.equal((await upload(null, { bytes: image, type: 'image/png', name: 'rx.png' })).status, 401);
  assert.equal((await upload(users.owner.token)).status, 400);
  assert.equal((await upload(users.owner.token, { bytes: Buffer.from('hello'), type: 'text/plain', name: 'a.txt' })).status, 415);
  assert.equal((await upload(users.owner.token, { bytes: Buffer.alloc(6 * 1024 * 1024), type: 'image/png', name: 'big.png' })).status, 413);
});

test('pipeline: LLM reading is used when available and its items are matched', async () => {
  const fakeLlm: ImageStructurer = {
    name: 'openai:fake',
    structureImage: async () => ({
      provider: 'openai:fake',
      transcription: 'Dr. Handwritten\nTab Glycomet 500 BD x 30 days',
      confidence: 85,
      result: {
        method: 'llm',
        unparsedLines: ['Dr. Handwritten'],
        items: [{ lineNo: 2, rawLine: 'Tab Glycomet 500 BD x 30 days', drugName: 'Glycomet 500', form: 'tablet', timesPerDay: 2, asNeeded: false, durationDays: 30, confidence: 0.85 }]
      }
    })
  };
  const id = await createPrescription(users.owner.id);
  await processPrescription(id, image, 'image/png', tesseractDeps(fakeLlm));

  const found = (await getPrescriptionForUser(id, users.owner.id))!;
  assert.equal(found.prescription.status, 'normalized');
  assert.equal(found.prescription.ocrProvider, 'openai:fake');
  assert.equal(found.items.length, 1);
  assert.equal(found.items[0].medicineName, 'Metformin 500 Tablet');
  assert.equal(found.items[0].durationDays, 30);
});

test('pipeline: if the LLM fails, Tesseract + rules take over', { timeout: 120_000 }, async () => {
  const brokenLlm: ImageStructurer = { name: 'openai:broken', structureImage: async () => { throw new Error('quota exceeded'); } };
  const id = await createPrescription(users.owner.id);
  await processPrescription(id, image, 'image/png', tesseractDeps(brokenLlm));

  const found = (await getPrescriptionForUser(id, users.owner.id))!;
  assert.equal(found.prescription.status, 'normalized');
  assert.equal(found.prescription.ocrProvider, 'tesseract');
  assert.equal(found.items.length, 3);
});

test('pipeline: an error anywhere ends as status failed with a reason, never stuck', async () => {
  const id = await createPrescription(users.owner.id);
  await processPrescription(id, image, 'image/png', {
    imageStructurer: null,
    ocr: async () => { throw new Error('OCR engine crashed'); },
    structureText: (text) => structurePrescription(text)
  });
  const found = (await getPrescriptionForUser(id, users.owner.id))!;
  assert.equal(found.prescription.status, 'failed');
  assert.match(found.prescription.error ?? '', /crashed/);
});

test('startup sweep: work interrupted by a restart is marked failed', async () => {
  const id = await createPrescription(users.owner.id);
  await dbPool.query(`UPDATE prescriptions SET status = 'ocr_processing', updated_at = NOW() - INTERVAL '30 minutes' WHERE id = $1`, [id]);
  assert.ok((await failStuckPrescriptions()) >= 1);
  const found = (await getPrescriptionForUser(id, users.owner.id))!;
  assert.equal(found.prescription.status, 'failed');
  assert.match(found.prescription.error ?? '', /interrupted/);
});

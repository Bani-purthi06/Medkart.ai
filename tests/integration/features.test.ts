// End to end through the gateway: catalogue, enrichment, symptom search, watchlist, alerts, refills, tracking, stream.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import WebSocket from '../../services/realtime-service/node_modules/ws';

import { startTestApp, type Session, type TestApp } from '../helpers';
import { redisClient, invalidateComparisons } from '@medcompare/cache-service';
import { dbPool } from '@medcompare/persistence-service';
import { runAlertJobs } from '../../services/alerts-service/src/index';
import { attachCompareStream } from '../../services/api-gateway/src/orchestrators/stream';

let app: TestApp;
let user: Session;
const ids: Record<string, number> = {};

before(async () => {
  app = await startTestApp('feat-test');
  user = await app.register();
  const rows = await dbPool.query('SELECT id, medicine_name FROM medicines');
  for (const r of rows.rows) ids[String(r.medicine_name)] = Number(r.id);
  await invalidateComparisons();
});

after(async () => {
  await invalidateComparisons();
  await app.close();
});

const get = (path: string) => app.call(path, { token: user.token });
const post = (path: string, body: unknown) => app.call(path, { token: user.token, body });

test('search: by name, salt, form, typo; requires login', async () => {
  assert.equal((await app.call('/medicines?q=dolo')).status, 401);
  const brand = await get('/medicines?q=dolo%20650');
  assert.deepEqual(brand.json.items.map((m: any) => m.medicineName), ['Paracetamol 650 Tablet']);
  assert.ok(brand.json.items[0].lowestPrice > 0);
  assert.equal(brand.json.items[0].nppaCeiling, 4);
  const salt = await get('/medicines?q=metformin');
  assert.ok(salt.json.items.length >= 3);
  const typo = await get('/medicines?q=metformim%20500');
  assert.equal(typo.json.items[0].medicineName, 'Metformin 500 Tablet');
  const syrups = await get('/medicines?form=Syrup');
  assert.ok(syrups.json.items.every((m: any) => m.dosageForm === 'Syrup'));
});

test('medicine detail: prices, NPPA, history, safe substitutes', async () => {
  const { status, json } = await get(`/medicines/${ids['Metformin 500 Tablet']}`);
  assert.equal(status, 200);
  assert.equal(json.medicine.isRxOnly, true);
  assert.equal(json.prices.length, 5);
  assert.equal(json.prices.filter((p: any) => p.isCheapest).length, 1);
  assert.ok(json.prices.every((p: any) => p.unitPrice > 0));
  assert.equal(json.nppa.isSample, true);
  assert.ok(json.history.length >= 1);
  assert.deepEqual(json.substitutes.map((s: any) => s.medicine.medicineName), ['Generic Metformin 500 Tablet']);
  assert.ok(json.substitutes[0].savingsPct > 0);
  assert.equal((await get('/medicines/999999')).status, 404);
  assert.equal((await get('/medicines/abc')).status, 404);
});

test('anomaly: an overpriced listing is flagged, queued for review and ranked last', async () => {
  const id = ids['Paracetamol 650 Tablet'];
  const original = (await dbPool.query('SELECT * FROM prices WHERE medicine_id = $1 ORDER BY platform_id LIMIT 1', [id])).rows[0] as any;
  try {
    await dbPool.query('UPDATE prices SET selling_price = 95, mrp = 99 WHERE id = $1', [original.id]);
    await invalidateComparisons(id);
    const { json } = await get(`/medicines/${id}`);
    const flagged = json.prices.find((p: any) => p.anomaly);
    assert.ok(flagged, 'expected a flagged price');
    assert.equal(flagged.anomaly.aboveCeiling, true);
    assert.match(flagged.anomaly.explanation, /above the NPPA ceiling/);
    assert.equal(json.prices[json.prices.length - 1].platformSlug, flagged.platformSlug);
    const queued = await dbPool.query("SELECT status FROM price_anomalies WHERE medicine_id = $1 AND selling_price = 95", [id]);
    assert.equal(queued.rows[0].status, 'pending_review');
  } finally {
    await dbPool.query('UPDATE prices SET selling_price = $2, mrp = $3 WHERE id = $1', [original.id, original.selling_price, original.mrp]);
    await dbPool.query('DELETE FROM price_anomalies WHERE medicine_id = $1 AND selling_price = 95', [id]);
    await dbPool.query('DELETE FROM price_history WHERE medicine_id = $1 AND selling_price = 95', [id]);
    await invalidateComparisons(id);
  }
});

test('interactions: known pair warned, safe pair silent, unknown name reported', async () => {
  const risky = await post('/interactions/check', { names: ['Glycomet 500', 'Hifenac 100', 'qzxvwk'] });
  assert.equal(risky.status, 200);
  assert.equal(risky.json.interactions.length, 1);
  assert.equal(risky.json.interactions[0].severity, 'moderate');
  assert.match(risky.json.interactions[0].summary, /doctor or pharmacist/);
  assert.equal(risky.json.interactions[0].verified, false);
  assert.deepEqual(risky.json.unresolved.map((u: any) => u.input), ['qzxvwk']);
  const quiet = await post('/interactions/check', { medicineIds: [ids['Cetirizine 10 Tablet'], ids['Montelukast 10 Tablet']] });
  assert.deepEqual(quiet.json.interactions, []);
  assert.match(quiet.json.disclaimer, /does not mean/);
  assert.equal((await post('/interactions/check', {})).status, 400);
});

test('condition search: emergency escalates; minor symptom gives OTC only', async () => {
  const emergency = await post('/condition/search', { symptoms: 'chest pain and sweating', age: 40 });
  assert.equal(emergency.json.outcome, 'emergency');
  assert.deepEqual(emergency.json.otcOptions, []);
  const fever = await post('/condition/search', { symptoms: 'mild fever since morning', age: 30 });
  assert.equal(fever.json.outcome, 'self_care');
  assert.deepEqual(fever.json.otcOptions.map((m: any) => m.medicineName), ['Paracetamol 500 Tablet']);
  assert.equal((await post('/condition/search', { symptoms: 'fever' })).status, 400, 'age is required');
});

test('watchlist -> price alert once -> read; another user sees nothing', async () => {
  const id = ids['Cetirizine 10 Tablet'];
  const dolo = ids['Paracetamol 650 Tablet'];
  const current = (await get('/medicines?q=dolo%20650')).json.items[0].lowestPrice;
  const created = await post('/watchlist', { medicineId: dolo, targetPrice: current + 1 });
  assert.equal(created.status, 201);
  await runAlertJobs();
  await runAlertJobs();
  const alerts = (await get('/alerts')).json.items.filter((a: any) => a.type === 'price_drop');
  assert.equal(alerts.length, 1, 'one alert per drop');
  assert.equal(alerts[0].triggeredPrice, current);
  assert.equal(alerts[0].medicine.id, dolo);
  assert.equal((await app.call(`/alerts/${alerts[0].id}/read`, { token: user.token, method: 'POST' })).status, 204);

  const list = (await get('/watchlist')).json.items;
  assert.equal(list[0].currentPrice, current);
  const stranger = await app.register('stranger');
  assert.deepEqual((await app.call('/watchlist', { token: stranger.token })).json.items, []);
  assert.equal((await app.call(`/watchlist/${list[0].id}`, { token: stranger.token, method: 'DELETE' })).status, 404);
  assert.equal((await app.call(`/alerts/${alerts[0].id}/read`, { token: stranger.token, method: 'POST' })).status, 404);

  assert.equal((await app.call(`/watchlist/${list[0].id}`, { token: user.token, method: 'PATCH', body: { targetPrice: 1 } })).status, 204);
  assert.equal((await app.call(`/watchlist/${list[0].id}`, { token: user.token, method: 'DELETE' })).status, 204);
  assert.equal((await post('/watchlist', { medicineId: 999999, targetPrice: 10 })).status, 404);
  assert.equal((await post('/watchlist', { medicineId: id, targetPrice: -1 })).status, 400);
});

test('refill reminders: due ones alert once and move forward', async () => {
  const id = ids['Metformin 500 Tablet'];
  const today = new Date().toISOString().slice(0, 10);
  const created = await post('/refills', { medicineId: id, intervalDays: 30, nextReminderOn: '2020-01-01' });
  assert.equal(created.status, 201);
  await runAlertJobs();
  await runAlertJobs();
  assert.equal((await get('/alerts')).json.items.filter((a: any) => a.type === 'refill').length, 1);
  const [reminder] = (await get('/refills')).json.items;
  assert.ok(reminder.nextReminderOn > today);
  assert.equal((await post('/refills', { medicineId: id, nextReminderOn: '2026-02-31' })).status, 400);
  assert.equal((await app.call(`/refills/${reminder.id}`, { token: user.token, method: 'PATCH', body: { isActive: false } })).status, 204);
  assert.equal((await app.call(`/refills/${reminder.id}`, { token: user.token, method: 'DELETE' })).status, 204);
});

test('click-out: returns the pharmacy link and records the saving', async () => {
  const id = ids['Metformin 500 Tablet'];
  const detail = (await get(`/medicines/${id}`)).json;
  const cheapest = detail.prices.find((p: any) => p.isCheapest);
  const click = await post('/track/click', { medicineId: id, platformId: cheapest.id });
  assert.match(click.json.url, /^https:\/\//);
  await new Promise((r) => setTimeout(r, 200));
  const event = (await dbPool.query("SELECT savings FROM analytics_events WHERE user_id = $1 AND event_type = 'click_out'", [user.id])).rows[0] as any;
  assert.equal(Number(event.savings), detail.savingsVsHighest);
  assert.equal((await post('/track/click', { medicineId: id, platformId: 999 })).status, 404);
});

test('profile and password', async () => {
  const updated = await app.call('/auth/me', { token: user.token, method: 'PATCH', body: { fullName: 'New Name', phone: '+91 98765 43210', notifyChannels: ['in_app', 'email'] } });
  assert.equal(updated.json.user.fullName, 'New Name');
  assert.deepEqual(updated.json.user.notifyChannels, ['in_app', 'email']);
  assert.equal((await post('/auth/password', { currentPassword: 'wrong', newPassword: 'Another1234' })).status, 400);
  assert.equal((await post('/auth/password', { currentPassword: 'Sup3rSecret99', newPassword: 'Another1234' })).status, 204);
  assert.equal((await app.call('/auth/login', { body: { email: user.email, password: 'Another1234' } })).status, 200);
});

test('stream: authenticates, sends match and comparison, rejects bad tokens and origins', async () => {
  const wss = attachCompareStream(app.server, ['http://allowed.test']);
  const url = `${app.base.replace('http', 'ws')}/compare/stream`;
  const run = (token: string, origin?: string) =>
    new Promise<{ events: any[]; code?: number; error?: boolean }>((resolve) => {
      const events: any[] = [];
      const socket = new WebSocket(url, origin ? { origin } : {});
      socket.on('open', () => socket.send(JSON.stringify({ type: 'auth', token })));
      socket.on('message', (data: Buffer) => {
        const event = JSON.parse(String(data));
        events.push(event);
        if (event.type === 'ready') socket.send(JSON.stringify({ type: 'compare', query: 'Dolo 650' }));
        if (event.type === 'done') socket.close(1000);
      });
      socket.on('close', (code: number) => resolve({ events, code }));
      socket.on('error', () => resolve({ events, error: true }));
    });

  const ok = await run(user.token, 'http://allowed.test');
  assert.deepEqual(ok.events.map((e) => e.type), ['ready', 'match', 'comparison', 'done']);
  assert.ok(ok.events[2].data.prices.length > 0);
  assert.equal((await run('bad-token')).code, 4401);
  assert.equal((await run(user.token, 'http://evil.test')).error, true);
  wss.close();
  assert.ok(redisClient);
});

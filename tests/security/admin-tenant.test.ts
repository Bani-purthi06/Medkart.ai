// Role guards and tenant isolation against the real routes and database.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { startTestApp, type Session, type TestApp } from '../helpers';
import { dbPool } from '@medcompare/persistence-service';

let app: TestApp;
let admin: Session;
let customer: Session;
const orgIds: number[] = [];

before(async () => {
  app = await startTestApp('sec-test');
  admin = await app.admin();
  customer = await app.register('customer');
});

after(async () => {
  await dbPool.query('DELETE FROM organisations WHERE id = ANY($1::bigint[])', [orgIds]);
  await dbPool.query("DELETE FROM platforms WHERE platform_slug = 'sectest'");
  await dbPool.query("DELETE FROM medicines WHERE medicine_name = 'SecTest 10 Tablet'");
  await dbPool.query("DELETE FROM salts WHERE salt_name = 'SecTestSalt'");
  await app.close();
});

const as = (session: Session, path: string, method?: string, body?: unknown) => app.call(path, { token: session.token, method, body });

const adminRoutes: [string, string][] = [
  ['GET', '/admin/dashboard'], ['GET', '/admin/catalog'], ['POST', '/admin/catalog'], ['GET', '/admin/users'], ['PATCH', '/admin/users/1'],
  ['GET', '/admin/organisations'], ['POST', '/admin/organisations'], ['GET', '/admin/pharmacy-sources'], ['POST', '/admin/pharmacy-sources'],
  ['PATCH', '/admin/pharmacy-sources/1mg'], ['POST', '/admin/pharmacy-sources/fetch'], ['GET', '/admin/anomalies'],
  ['PATCH', '/admin/anomalies/1'], ['POST', '/admin/alerts/run']
];

test('every admin route refuses anonymous users (401) and customers (403)', async () => {
  for (const [method, path] of adminRoutes) {
    assert.equal((await app.call(path, { method })).status, 401, `${method} ${path}`);
    assert.equal((await as(customer, path, method, method === 'GET' ? undefined : {})).status, 403, `${method} ${path}`);
  }
});

test('admin: dashboard, catalogue, pharmacy sources and anomaly review work', async () => {
  const dashboard = await as(admin, '/admin/dashboard');
  assert.equal(dashboard.status, 200);
  assert.ok(dashboard.json.counts.medicines > 20);

  const added = await as(admin, '/admin/catalog', 'POST', { medicineName: 'SecTest 10 Tablet', brandName: 'SecTestBrand', saltName: 'SecTestSalt', strength: '10 mg', dosageForm: 'Tablet' });
  assert.equal(added.status, 201);
  assert.equal((await as(admin, '/admin/catalog', 'POST', { medicineName: 'SecTest 10 Tablet', brandName: 'x', saltName: 'SecTestSalt', strength: '10 mg', dosageForm: 'Tablet' })).status, 409);
  assert.equal((await as(customer, '/medicines?q=SecTestBrand')).json.items.length, 1);

  const bad = await as(admin, '/admin/pharmacy-sources', 'POST', { name: 'Evil', slug: 'sectest', baseUrl: 'javascript:alert(1)' });
  assert.equal(bad.status, 400);
  assert.equal((await as(admin, '/admin/pharmacy-sources', 'POST', { name: 'SecTest Pharmacy', slug: 'sectest', baseUrl: 'https://example.test' })).status, 201);
  const source = (await as(admin, '/admin/pharmacy-sources')).json.items.find((s: any) => s.slug === 'sectest');
  assert.equal(source.enabled, false);
  assert.equal(source.hasConnector, false);

  const dolo = (await as(customer, '/medicines?q=dolo%20500')).json.items[0].id;
  try {
    assert.equal((await as(admin, '/admin/pharmacy-sources/netmeds', 'PATCH', { enabled: false })).status, 204);
    const prices = (await as(customer, `/medicines/${dolo}`)).json.prices;
    assert.ok(prices.every((p: any) => p.platformSlug !== 'netmeds'), 'disabled source is hidden at once');
  } finally {
    await as(admin, '/admin/pharmacy-sources/netmeds', 'PATCH', { enabled: true });
  }
  assert.equal((await as(admin, '/admin/pharmacy-sources/fetch', 'POST', { medicineId: dolo })).status, 409, 'live fetch is off');

  const inserted = await dbPool.query(
    "INSERT INTO price_anomalies (medicine_id, platform_id, selling_price, score, explanation) VALUES ($1, 1, 12345, 90, 'test') RETURNING id",
    [dolo]
  );
  const anomalyId = Number(inserted.rows[0].id);
  try {
    assert.equal((await as(admin, `/admin/anomalies/${anomalyId}`, 'PATCH', { status: 'dismissed', note: 'checked' })).status, 204);
    assert.ok((await as(admin, '/admin/anomalies?status=dismissed')).json.items.some((a: any) => a.id === anomalyId));
  } finally {
    await dbPool.query('DELETE FROM price_anomalies WHERE id = $1', [anomalyId]);
  }
});

test('tenant isolation: org admins see only their own organisation, in aggregate', async () => {
  for (const name of ['SecTest Insurer A', 'SecTest Hospital B']) {
    const org = await as(admin, '/admin/organisations', 'POST', { name: `${name} ${Date.now()}`, orgType: 'insurer' });
    assert.equal(org.status, 201);
    orgIds.push(org.json.id);
  }
  const [a, b] = orgIds;

  const person = await app.register('orgadmin');
  assert.equal((await as(admin, `/admin/users/${person.id}`, 'PATCH', { role: 'org_admin' })).status, 400, 'needs an organisation');
  assert.equal((await as(admin, `/admin/users/${person.id}`, 'PATCH', { role: 'org_admin', orgId: a })).status, 204);
  const orgAdmin = await app.login(person.email);

  const own = await as(orgAdmin, `/org/summary?orgId=${b}`);
  assert.equal(own.status, 200);
  assert.equal(own.json.organisation.id, a, 'orgId in the query is ignored for org admins');
  assert.equal(own.json.report, null, 'small groups get no figures');

  for (let i = 0; i < 4; i++) {
    const member = await app.register(`member${i}`);
    await as(admin, `/admin/users/${member.id}`, 'PATCH', { orgId: a });
  }
  const report = (await as(orgAdmin, '/org/summary')).json.report;
  assert.ok(report);
  assert.deepEqual(report.mostCompared, [], 'no medicine names for organisations');

  assert.equal((await as(admin, `/org/summary?orgId=${b}`)).json.organisation.id, b);
  assert.equal((await as(admin, '/org/summary')).status, 400);
  assert.equal((await as(customer, '/org/summary')).status, 403);
  assert.equal((await as(orgAdmin, '/admin/users')).status, 403);

  // Losing the role takes effect immediately, even though the old token still says org_admin.
  await as(admin, `/admin/users/${person.id}`, 'PATCH', { role: 'customer' });
  assert.equal((await as(orgAdmin, '/org/summary')).status, 403);
});

test('deactivated accounts cannot log in or refresh; admins cannot lock themselves out', async () => {
  const victim = await app.register('victim');
  assert.equal((await as(admin, `/admin/users/${victim.id}`, 'PATCH', { active: false })).status, 204);
  assert.equal((await app.call('/auth/login', { body: { email: victim.email, password: 'Sup3rSecret99' } })).status, 403);
  assert.equal((await app.call('/auth/refresh', { body: { refreshToken: victim.refreshToken } })).status, 401);
  assert.equal((await as(admin, `/admin/users/${admin.id}`, 'PATCH', { active: false })).status, 400);
});

test('hardening: security headers, request ids, safe errors, injection attempts', async () => {
  const response = await fetch(`${app.base}/auth/me`);
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  const body = (await response.json()) as any;
  assert.equal(body.error.code, 'unauthorized');
  assert.equal(body.error.requestId, response.headers.get('x-request-id'));

  const malformed = await fetch(`${app.base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
  assert.equal(malformed.status, 400);
  const injected = await as(customer, `/medicines?q=${encodeURIComponent("' OR 1=1; DROP TABLE users; --")}`);
  assert.equal(injected.status, 200);
  assert.equal((await as(admin, `/admin/users?search=${encodeURIComponent("%' OR '1'='1")}`)).json.items.length, 0);
  assert.equal((await fetch(`${app.origin}/ready`)).status, 200);
  assert.equal((await app.call('/nothing')).status, 404);
});

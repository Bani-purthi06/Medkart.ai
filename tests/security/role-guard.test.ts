import assert from 'node:assert/strict';
import { test } from 'node:test';
import jwt from '../../services/auth-service/node_modules/jsonwebtoken';

import { AuthError } from '@medcompare/auth-service';
import { signAccessToken, signRefreshToken } from '../../services/auth-service/src/jwt/tokens';
import { authenticate, requireRole, tenantScope } from '../../services/api-gateway/src/middleware/auth.middleware';

type Req = { headers: Record<string, string | undefined>; query: Record<string, unknown>; auth?: any; tenantOrgId?: number | null };

function run(mw: (req: any, res: any, next: (e?: unknown) => void) => void, req: Partial<Req>): { req: Req; error: unknown } {
  const full: Req = { headers: {}, query: {}, ...req };
  let error: unknown;
  mw(full, {}, (e) => {
    error = e;
  });
  return { req: full, error };
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
const user = (role: 'customer' | 'org_admin' | 'platform_admin', orgId: number | null = null) => ({ id: 1, role, orgId });

function assertAuthError(error: unknown, status: number) {
  assert.ok(error instanceof AuthError, `expected AuthError, got ${String(error)}`);
  assert.equal(error.status, status);
}

test('authenticate: rejects missing, malformed, forged and wrong-type tokens', () => {
  assertAuthError(run(authenticate, {}).error, 401);
  assertAuthError(run(authenticate, { headers: bearer('garbage') }).error, 401);
  assertAuthError(run(authenticate, { headers: bearer(jwt.sign({ role: 'platform_admin', type: 'access' }, 'wrong-secret', { subject: '1' })) }).error, 401);
  const unsigned = jwt.sign({ role: 'platform_admin', type: 'access' }, '', { algorithm: 'none', subject: '1' });
  assertAuthError(run(authenticate, { headers: bearer(unsigned) }).error, 401);
  assertAuthError(run(authenticate, { headers: bearer(signRefreshToken(1)) }).error, 401);
});

test('authenticate: rejects expired tokens', () => {
  const previous = process.env.ACCESS_TOKEN_TTL_SECONDS;
  process.env.ACCESS_TOKEN_TTL_SECONDS = '-10';
  const expired = signAccessToken(user('customer'));
  if (previous === undefined) delete process.env.ACCESS_TOKEN_TTL_SECONDS;
  else process.env.ACCESS_TOKEN_TTL_SECONDS = previous;
  assertAuthError(run(authenticate, { headers: bearer(expired) }).error, 401);
});

test('authenticate: accepts a valid access token and exposes role and org', () => {
  const { req, error } = run(authenticate, { headers: bearer(signAccessToken(user('org_admin', 7))) });
  assert.equal(error, undefined);
  assert.deepEqual(req.auth, { userId: 1, role: 'org_admin', orgId: 7 });
});

test('requireRole: customers cannot reach admin routes, admins can', () => {
  const guard = requireRole('platform_admin');
  assertAuthError(run(guard, { auth: { userId: 1, role: 'customer', orgId: null } }).error, 403);
  assertAuthError(run(guard, { auth: { userId: 1, role: 'org_admin', orgId: 7 } }).error, 403);
  assert.equal(run(guard, { auth: { userId: 1, role: 'platform_admin', orgId: null } }).error, undefined);
  assertAuthError(run(guard, {}).error, 401);
});

test('tenantScope: org admin is pinned to own org even if ?orgId targets another', () => {
  const { req, error } = run(tenantScope, { auth: { userId: 1, role: 'org_admin', orgId: 7 }, query: { orgId: '999' } });
  assert.equal(error, undefined);
  assert.equal(req.tenantOrgId, 7);
});

test('tenantScope: org admin without an org and customers are refused', () => {
  assertAuthError(run(tenantScope, { auth: { userId: 1, role: 'org_admin', orgId: null } }).error, 403);
  assertAuthError(run(tenantScope, { auth: { userId: 1, role: 'customer', orgId: null } }).error, 403);
  assertAuthError(run(tenantScope, {}).error, 401);
});

test('tenantScope: platform admin may pick an org or see all', () => {
  const picked = run(tenantScope, { auth: { userId: 1, role: 'platform_admin', orgId: null }, query: { orgId: '5' } });
  assert.equal(picked.req.tenantOrgId, 5);
  const all = run(tenantScope, { auth: { userId: 1, role: 'platform_admin', orgId: null } });
  assert.equal(all.req.tenantOrgId, null);
});

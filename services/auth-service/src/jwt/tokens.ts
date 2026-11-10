import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

import { loadEnv } from '@medcompare/shared-config';
import type { Role, User } from '@medcompare/shared-types';

import { AuthError } from '../errors';

export interface AuthContext {
  userId: number;
  role: Role;
  orgId: number | null;
}

export interface RefreshContext {
  userId: number;
  jti: string;
  expiresAt: number;
}

const ALGORITHM = 'HS256';

export function signAccessToken(user: Pick<User, 'id' | 'role' | 'orgId'>): string {
  const { jwtSecret, accessTokenTtlSeconds } = loadEnv();
  return jwt.sign({ role: user.role, orgId: user.orgId, type: 'access' }, jwtSecret, {
    algorithm: ALGORITHM,
    subject: String(user.id),
    expiresIn: accessTokenTtlSeconds
  });
}

export function signRefreshToken(userId: number): string {
  const { jwtSecret, refreshTokenTtlSeconds } = loadEnv();
  return jwt.sign({ type: 'refresh' }, jwtSecret, {
    algorithm: ALGORITHM,
    subject: String(userId),
    jwtid: randomUUID(),
    expiresIn: refreshTokenTtlSeconds
  });
}

function verify(token: string, type: 'access' | 'refresh'): jwt.JwtPayload {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, loadEnv().jwtSecret, { algorithms: [ALGORITHM] });
  } catch {
    throw new AuthError('Invalid or expired token', 401);
  }
  if (typeof payload === 'string' || payload.type !== type || !payload.sub) {
    throw new AuthError('Invalid token', 401);
  }
  return payload;
}

export function verifyAccessToken(token: string): AuthContext {
  const payload = verify(token, 'access');
  return { userId: Number(payload.sub), role: payload.role as Role, orgId: (payload.orgId as number | null) ?? null };
}

export function verifyRefreshToken(token: string): RefreshContext {
  const payload = verify(token, 'refresh');
  if (!payload.jti || !payload.exp) throw new AuthError('Invalid token', 401);
  return { userId: Number(payload.sub), jti: payload.jti, expiresAt: payload.exp };
}

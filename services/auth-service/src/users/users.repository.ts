import { dbPool } from '@medcompare/persistence-service';
import type { Role, User } from '@medcompare/shared-types';

import { AuthError } from '../errors';

export interface UserWithHash extends User {
  passwordHash: string | null;
  isActive: boolean;
}

function mapUser(row: Record<string, unknown>): UserWithHash {
  return {
    id: Number(row.id),
    email: String(row.email),
    fullName: row.full_name ? String(row.full_name) : undefined,
    role: row.role as Role,
    orgId: row.org_id === null ? null : Number(row.org_id),
    passwordHash: row.password_hash ? String(row.password_hash) : null,
    isActive: row.is_active !== false
  };
}

export function toPublicUser(user: UserWithHash): User {
  const { passwordHash: _passwordHash, isActive: _isActive, ...publicUser } = user;
  return publicUser;
}

export async function findUserByEmail(email: string): Promise<UserWithHash | null> {
  const result = await dbPool.query('SELECT * FROM users WHERE email = $1', [email]);
  return result.rowCount === 0 ? null : mapUser(result.rows[0]);
}

export async function findUserById(id: number): Promise<UserWithHash | null> {
  const result = await dbPool.query('SELECT * FROM users WHERE id = $1', [id]);
  return result.rowCount === 0 ? null : mapUser(result.rows[0]);
}

export async function createUser(input: {
  email: string;
  passwordHash: string;
  fullName?: string;
  role?: Role;
  orgId?: number | null;
}): Promise<UserWithHash> {
  try {
    const result = await dbPool.query(
      'INSERT INTO users (email, password_hash, full_name, role, org_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [input.email, input.passwordHash, input.fullName ?? null, input.role ?? 'customer', input.orgId ?? null]
    );
    return mapUser(result.rows[0]);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') throw new AuthError('Email already registered', 409);
    throw error;
  }
}

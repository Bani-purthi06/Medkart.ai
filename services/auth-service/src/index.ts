import bcrypt from 'bcryptjs';

import { setPasswordHash, updateUserAccess } from '@medcompare/persistence-service';
import type { AuthTokens, User } from '@medcompare/shared-types';

import { AuthError } from './errors';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from './jwt/tokens';
import { passwordProblem } from './policies/password.policy';
import { consumeRefreshToken } from './refresh/revocation';
import { createUser, findUserByEmail, findUserById, toPublicUser, type UserWithHash } from './users/users.repository';

const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown so login timing does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password-0', BCRYPT_ROUNDS);

export interface AuthResult {
  user: User;
  tokens: AuthTokens;
}

function issueTokens(user: UserWithHash): AuthResult {
  return {
    user: toPublicUser(user),
    tokens: { accessToken: signAccessToken(user), refreshToken: signRefreshToken(user.id) }
  };
}

const normaliseEmail = (email: string) => email.trim().toLowerCase();

export async function register(input: { email: string; password: string; fullName?: string }): Promise<AuthResult> {
  const problem = passwordProblem(input.password);
  if (problem) throw new AuthError(problem, 400);

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await createUser({ email: normaliseEmail(input.email), passwordHash, fullName: input.fullName });
  return issueTokens(user);
}

export async function login(input: { email: string; password: string }): Promise<AuthResult> {
  const user = await findUserByEmail(normaliseEmail(input.email));
  const valid = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !user.passwordHash || !valid) throw new AuthError('Invalid email or password', 401);
  if (!user.isActive) throw new AuthError('This account has been deactivated', 403);
  return issueTokens(user);
}

export async function changePassword(userId: number, currentPassword: string, newPassword: string): Promise<void> {
  const user = await findUserById(userId);
  if (!user?.passwordHash || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AuthError('Current password is incorrect', 400);
  }
  const problem = passwordProblem(newPassword);
  if (problem) throw new AuthError(problem, 400);
  await setPasswordHash(userId, await bcrypt.hash(newPassword, BCRYPT_ROUNDS));
}

// Creates (or promotes) a platform administrator. Only reachable from the command line, never over HTTP.
export async function ensurePlatformAdmin(email: string, password: string): Promise<'created' | 'promoted'> {
  const problem = passwordProblem(password);
  if (problem) throw new AuthError(problem, 400);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const existing = await findUserByEmail(normaliseEmail(email));
  if (existing) {
    await setPasswordHash(existing.id, passwordHash);
    await updateUserAccess(existing.id, { role: 'platform_admin', active: true });
    return 'promoted';
  }
  await createUser({ email: normaliseEmail(email), passwordHash, fullName: 'Platform Admin', role: 'platform_admin' });
  return 'created';
}

export async function refresh(refreshToken: string): Promise<AuthResult> {
  const claims = verifyRefreshToken(refreshToken);
  const firstUse = await consumeRefreshToken(claims.jti, claims.expiresAt);
  if (!firstUse) throw new AuthError('Refresh token already used or revoked', 401);

  const user = await findUserById(claims.userId);
  if (!user || !user.isActive) throw new AuthError('Invalid token', 401);
  return issueTokens(user);
}

export async function logout(refreshToken: string): Promise<void> {
  const claims = verifyRefreshToken(refreshToken);
  await consumeRefreshToken(claims.jti, claims.expiresAt);
}

export async function getCurrentUser(userId: number): Promise<User> {
  const user = await findUserById(userId);
  if (!user) throw new AuthError('Invalid token', 401);
  return toPublicUser(user);
}

export { AuthError } from './errors';
export { verifyAccessToken, type AuthContext } from './jwt/tokens';
export { hasPermission, hasRole, type Permission } from './rbac/roles';
export { createOrganisation, getOrganisationById } from './tenants/organisations.repository';
export { createUser } from './users/users.repository';
export { SSO_STATUS } from './sso';

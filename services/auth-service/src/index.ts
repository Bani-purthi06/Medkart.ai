import bcrypt from 'bcryptjs';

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
  return issueTokens(user);
}

export async function refresh(refreshToken: string): Promise<AuthResult> {
  const claims = verifyRefreshToken(refreshToken);
  const firstUse = await consumeRefreshToken(claims.jti, claims.expiresAt);
  if (!firstUse) throw new AuthError('Refresh token already used or revoked', 401);

  const user = await findUserById(claims.userId);
  if (!user) throw new AuthError('Invalid token', 401);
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

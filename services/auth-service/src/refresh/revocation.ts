import { redisClient } from '@medcompare/cache-service';

let connecting: Promise<unknown> | null = null;

async function ensureRedis(): Promise<void> {
  if (redisClient.isOpen) return;
  connecting ??= redisClient.connect().finally(() => {
    connecting = null;
  });
  await connecting;
}

const revokedKey = (jti: string) => `auth:revoked:${jti}`;

// True only for the first caller (atomic SET NX), so a refresh token works exactly once.
export async function consumeRefreshToken(jti: string, expiresAtEpochSeconds: number): Promise<boolean> {
  await ensureRedis();
  const ttl = Math.max(1, expiresAtEpochSeconds - Math.floor(Date.now() / 1000));
  const result = await redisClient.set(revokedKey(jti), '1', { EX: ttl, NX: true });
  return result === 'OK';
}

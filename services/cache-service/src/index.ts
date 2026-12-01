import { createClient } from 'redis';

import { loadEnv } from '@medcompare/shared-config';

const { redisUrl } = loadEnv();

export const redisClient = createClient({ url: redisUrl });

redisClient.on('error', (error) => {
  console.error('[ERROR] redis client error', error);
});

// Drops cached comparisons for one medicine, or all of them (after prices, platforms or reviews change).
export async function invalidateComparisons(medicineId?: number): Promise<void> {
  if (!redisClient.isOpen) await redisClient.connect();
  if (medicineId !== undefined) {
    await redisClient.del(`compare:${medicineId}:all`);
    return;
  }
  for await (const key of redisClient.scanIterator({ MATCH: 'compare:*', COUNT: 100 })) await redisClient.del(key);
}

export { buildCacheKey } from './keys/cache-key-builder';
export { cacheTtlForPlatform, PLATFORM_CACHE_TTL_SECONDS } from './ttl-policies/platform-ttl.config';

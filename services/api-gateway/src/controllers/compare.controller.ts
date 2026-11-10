import type { NextFunction, Request, Response } from 'express';

import { rxStatusOf } from '@medcompare/catalog-kb-service';
import { buildCacheKey, cacheTtlForPlatform, redisClient } from '@medcompare/cache-service';
import { isStale, liveFetchEnabled, refreshInBackground } from '@medcompare/fetch-service';
import { assertComparison, buildComparison, type Comparison } from '@medcompare/normalization-output-service';
import { formatSalt, resolveMedicine, saltsForMedicine } from '@medcompare/normalization-service';
import { getMedicineById, getPricesByMedicineId, listPlatforms } from '@medcompare/persistence-service';
import { rankPrices } from '@medcompare/ranking-service';
import { logger } from '@medcompare/shared-utils';

async function readCache(key: string): Promise<Comparison | null> {
  try {
    if (!redisClient.isOpen) await redisClient.connect();
    const cached = await redisClient.get(key);
    return cached ? assertComparison(JSON.parse(cached)) : null;
  } catch (error) {
    logger.warn('compare cache read failed', { error: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

async function writeCache(key: string, value: Comparison): Promise<void> {
  try {
    if (!redisClient.isOpen) await redisClient.connect();
    await redisClient.set(key, JSON.stringify(value), { EX: cacheTtlForPlatform('default') });
  } catch (error) {
    logger.warn('compare cache write failed', { error: error instanceof Error ? error.message : String(error) });
  }
}

async function clearCache(key: string): Promise<void> {
  try {
    if (!redisClient.isOpen) await redisClient.connect();
    await redisClient.del(key);
  } catch (error) {
    logger.warn('compare cache clear failed', { error: error instanceof Error ? error.message : String(error) });
  }
}

export async function compareMedicineController(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = String(req.params.medicineName).trim();
    const resolution = await resolveMedicine(query);

    const medicine = resolution.medicineId === null ? null : await getMedicineById(resolution.medicineId);
    if (!medicine) {
      res.status(404).json({ message: `Medicine not found for ${query}`, suggestions: resolution.suggestions });
      return;
    }

    const match = {
      query,
      status: resolution.status,
      matchedText: resolution.matchedText,
      score: resolution.score,
      alternatives: resolution.alternatives,
      suggestions: resolution.suggestions
    };

    const cacheKey = buildCacheKey(String(medicine.id), 'all');
    if (liveFetchEnabled() && (await isStale(medicine.id))) {
      refreshInBackground(medicine, () => clearCache(cacheKey));
    }

    const cached = await readCache(cacheKey);
    if (cached) {
      res.json({ source: 'cache', match, data: cached });
      return;
    }

    const [salts, prices, platforms] = await Promise.all([saltsForMedicine(medicine.id), getPricesByMedicineId(medicine.id), listPlatforms()]);
    const built = buildComparison({ medicine, salts: salts.map(formatSalt), rxStatus: rxStatusOf(medicine), prices, platforms });
    const comparison = assertComparison({ ...built, prices: rankPrices(built.prices) });

    if (comparison.prices.length > 0) await writeCache(cacheKey, comparison);
    res.json({ source: 'database', match, data: comparison });
  } catch (error) {
    next(error);
  }
}

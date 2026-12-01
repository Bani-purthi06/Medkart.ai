import { detectAnomalies, findCeiling, queueForReview, rankingPenalty, unitsInPack } from '@medcompare/ai-enrichment-service';
import { buildCacheKey, cacheTtlForPlatform, redisClient } from '@medcompare/cache-service';
import { rxStatusOf } from '@medcompare/catalog-kb-service';
import { isStale, liveFetchEnabled, refreshInBackground } from '@medcompare/fetch-service';
import { assertComparison, buildComparison, type Comparison } from '@medcompare/normalization-output-service';
import { formatSalt, saltsForMedicine } from '@medcompare/normalization-service';
import { getPricesByMedicineId, listCeilings, listPlatforms, saveRankingSnapshot } from '@medcompare/persistence-service';
import { rankPrices } from '@medcompare/ranking-service';
import type { Medicine } from '@medcompare/shared-types';
import { logger } from '@medcompare/shared-utils';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function withCache<T>(action: () => Promise<T>, fallback: T, what: string): Promise<T> {
  try {
    if (!redisClient.isOpen) await redisClient.connect();
    return await action();
  } catch (error) {
    logger.warn(`compare cache ${what} failed`, { error: message(error) });
    return fallback;
  }
}

const cacheKey = (medicineId: number) => buildCacheKey(String(medicineId), 'all');

async function build(medicine: Medicine): Promise<Comparison> {
  const [salts, prices, platforms, ceilings] = await Promise.all([
    saltsForMedicine(medicine.id),
    getPricesByMedicineId(medicine.id),
    listPlatforms(),
    listCeilings()
  ]);
  const built = buildComparison({ medicine, salts: salts.map(formatSalt), rxStatus: rxStatusOf(medicine), prices, platforms });
  const ceiling = findCeiling({ salts, strength: medicine.strength ?? null, dosageForm: medicine.dosageForm ?? null }, ceilings);

  const withUnits = built.prices.map((price) => ({ price, units: unitsInPack(price.packSize) }));
  const results = detectAnomalies(
    withUnits.map(({ price, units }) => ({ key: price.platform.slug, sellingPrice: price.sellingPrice, mrp: price.mrp, units })),
    ceiling
  );

  const anomalyScores: Record<string, number> = {};
  const annotated = await Promise.all(
    withUnits.map(async ({ price, units }, i) => {
      const result = results[i];
      const row = { ...price, unitPrice: units ? Math.round((price.sellingPrice / units) * 100) / 100 : undefined };
      if (!result.flagged) return row;
      const status = await queueForReview(medicine.id, price.platform.id, price.sellingPrice, result);
      // An admin who dismissed the flag overrules the model.
      if (status === 'dismissed') return row;
      anomalyScores[price.platform.slug] = rankingPenalty(result);
      return { ...row, anomaly: { score: result.score, aboveCeiling: result.aboveCeiling, explanation: result.explanation! } };
    })
  );

  const comparison = assertComparison({
    ...built,
    prices: rankPrices(annotated, { anomalyScores }),
    nppa: ceiling ? { ceilingPerUnit: ceiling.ceilingPerUnit, isSample: ceiling.isSample, source: ceiling.source } : undefined
  });
  await saveRankingSnapshot(
    medicine.id,
    comparison.prices.map((p) => ({ platform: p.platform.slug, price: p.sellingPrice, score: p.rankScore }))
  ).catch((error) => logger.warn('ranking snapshot failed', { error: message(error) }));
  return comparison;
}

export async function comparisonFor(medicine: Medicine): Promise<{ source: 'cache' | 'database'; data: Comparison }> {
  const key = cacheKey(medicine.id);
  if (liveFetchEnabled() && (await isStale(medicine.id))) {
    refreshInBackground(medicine, () => withCache(async () => void (await redisClient.del(key)), undefined, 'clear'));
  }

  const cached = await withCache<Comparison | null>(
    async () => {
      const raw = await redisClient.get(key);
      return raw ? assertComparison(JSON.parse(raw)) : null;
    },
    null,
    'read'
  );
  if (cached) return { source: 'cache', data: cached };

  const data = await build(medicine);
  if (data.prices.length > 0) {
    await withCache(async () => void (await redisClient.set(key, JSON.stringify(data), { EX: cacheTtlForPlatform('default') })), undefined, 'write');
  }
  return { source: 'database', data };
}

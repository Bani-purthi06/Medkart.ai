import { invalidateComparisons } from '@medcompare/cache-service';
import { listAnomalies, reviewAnomaly, type AnomalyStatus } from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

export { listAnomalies };

export async function decideAnomaly(id: number, status: AnomalyStatus, reviewerId: number, note?: string): Promise<boolean> {
  const medicineId = await reviewAnomaly(id, status, reviewerId, note);
  if (medicineId === null) return false;
  // A dismissed or confirmed flag changes what shoppers see, so the cached comparison is dropped.
  await invalidateComparisons(medicineId).catch((error) => logger.warn('cache clear failed', { error: String(error) }));
  return true;
}

import { getLatestPriceTime } from '@medcompare/persistence-service';
import type { Medicine } from '@medcompare/shared-types';
import { logger } from '@medcompare/shared-utils';

import { refreshPrices } from './refresh';

// Off by default: live scraping contacts third-party sites, so it must be switched on deliberately.
export function liveFetchEnabled(): boolean {
  return process.env.LIVE_FETCH_ENABLED === 'true';
}

export async function isStale(medicineId: number): Promise<boolean> {
  const latest = await getLatestPriceTime(medicineId);
  const maxAgeMs = Number(process.env.PRICE_STALE_HOURS ?? 6) * 60 * 60 * 1000;
  return latest === null || Date.now() - latest.getTime() > maxAgeMs;
}

const inFlight = new Set<number>();

// Fire-and-forget: the caller answers from stored prices now; fresh ones show up on a later request.
export function refreshInBackground(medicine: Pick<Medicine, 'id' | 'medicineName' | 'brandName'>, onDone?: () => Promise<void>): void {
  if (inFlight.has(medicine.id)) return;
  inFlight.add(medicine.id);

  refreshPrices(medicine)
    .then(async (outcomes) => {
      logger.info('price refresh finished', { medicine: medicine.medicineName, outcomes });
      if (outcomes.some((o) => o.status === 'updated')) await onDone?.();
    })
    .catch((error) => logger.error('price refresh failed', { medicine: medicine.medicineName, error: String(error) }))
    .finally(() => inFlight.delete(medicine.id));
}

import { invalidateComparisons } from '@medcompare/cache-service';
import { getConnector, liveFetchEnabled, refreshPrices } from '@medcompare/fetch-service';
import { addPharmacySource, getMedicineById, listPharmacySources, setPlatformActive } from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

const dropCache = () => invalidateComparisons().catch((error) => logger.warn('cache clear failed', { error: String(error) }));

export async function listSources() {
  return (await listPharmacySources()).map((source) => ({ ...source, hasConnector: Boolean(getConnector(source.slug)) }));
}

export async function addSource(input: Parameters<typeof addPharmacySource>[0]) {
  return addPharmacySource(input);
}

export async function setSourceEnabled(slug: string, enabled: boolean): Promise<boolean> {
  const changed = await setPlatformActive(slug, enabled);
  if (changed) await dropCache();
  return changed;
}

// Manual "fetch now" for one medicine across every enabled source.
export async function runFetch(medicineId: number) {
  if (!liveFetchEnabled()) return { status: 'disabled' as const, message: 'Live fetching is off. Set LIVE_FETCH_ENABLED=true to turn it on.' };
  const medicine = await getMedicineById(medicineId);
  if (!medicine) return { status: 'not_found' as const, message: 'Medicine not found' };
  const outcomes = await refreshPrices(medicine);
  await dropCache();
  return { status: 'done' as const, outcomes };
}

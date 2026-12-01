import { canonicalize } from '@medcompare/normalization-service';
import { recordFetchStatus, replacePlatformPrice } from '@medcompare/persistence-service';
import type { Medicine } from '@medcompare/shared-types';

import { listEnabledConnectors, type EnabledPlatform } from '../connectors/registry';
import type { ScrapedPrice } from '../connectors/types';

export interface PlatformOutcome {
  platform: string;
  status: 'updated' | 'no_match' | 'error';
  sellingPrice?: number;
  message?: string;
}

type RefreshTarget = Pick<Medicine, 'id' | 'medicineName' | 'brandName'>;

export interface RefreshDeps {
  enabled: () => Promise<EnabledPlatform[]>;
  save: typeof replacePlatformPrice;
  timeoutMs: number;
  record?: (platformId: number, status: string, error?: string) => Promise<void>;
  // Called as each platform finishes, for progressive streaming.
  onOutcome?: (outcome: PlatformOutcome) => void;
}

const defaultDeps = (): RefreshDeps => ({
  enabled: listEnabledConnectors,
  save: replacePlatformPrice,
  record: recordFetchStatus,
  timeoutMs: Number(process.env.FETCH_TIMEOUT_MS ?? 20000)
});

// A search page lists many products. Keep only listings that contain the medicine's name and every
// number in it (the strength), under either its generic or brand name; take the cheapest of those.
export function pickListing(listings: ScrapedPrice[], medicine: RefreshTarget): ScrapedPrice | null {
  const wanted = [medicine.medicineName, medicine.brandName].map(canonicalize).map((name) => ({
    word: name.split(' ')[0],
    numbers: name.match(/\d+(\.\d+)?/g) ?? []
  }));

  const matches = listings.filter((listing) => {
    const text = canonicalize(listing.productName);
    const tokens = new Set(text.split(' '));
    return wanted.some(({ word, numbers }) => text.includes(word) && numbers.every((n) => tokens.has(n)));
  });
  return matches.sort((a, b) => a.sellingPrice - b.sellingPrice)[0] ?? null;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
    promise.then(
      (value) => (clearTimeout(timer), resolve(value)),
      (error) => (clearTimeout(timer), reject(error))
    );
  });
}

// Platforms run in parallel and fail independently: one broken site never blocks the others.
export async function refreshPricesWith(deps: RefreshDeps, medicine: RefreshTarget): Promise<PlatformOutcome[]> {
  const enabled = await deps.enabled();

  const fetchOne = async ({ platformId, connector }: EnabledPlatform): Promise<PlatformOutcome> => {
      try {
        const listings = await withTimeout(connector.search(medicine.medicineName), deps.timeoutMs);
        const chosen = pickListing(listings, medicine);
        if (!chosen) return { platform: connector.slug, status: 'no_match' };

        await deps.save({
          medicineId: medicine.id,
          platformId,
          mrp: chosen.mrp,
          sellingPrice: chosen.sellingPrice,
          packSize: chosen.packSize,
          sourceUrl: chosen.sourceUrl,
          deliveryEta: chosen.deliveryEta
        });
        return { platform: connector.slug, status: 'updated', sellingPrice: chosen.sellingPrice };
      } catch (error) {
        return { platform: connector.slug, status: 'error', message: error instanceof Error ? error.message : String(error) };
      }
  };

  return Promise.all(
    enabled.map(async (platform) => {
      const outcome = await fetchOne(platform);
      await deps.record?.(platform.platformId, outcome.status, outcome.message).catch(() => undefined);
      deps.onOutcome?.(outcome);
      return outcome;
    })
  );
}

export function refreshPrices(medicine: RefreshTarget, onOutcome?: RefreshDeps['onOutcome']): Promise<PlatformOutcome[]> {
  return refreshPricesWith({ ...defaultDeps(), onOutcome }, medicine);
}

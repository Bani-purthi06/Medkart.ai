import type { Medicine, Platform, Price, RxStatus } from '@medcompare/shared-types';

import type { Comparison, PlatformPrice } from '../schema/comparison';

export interface ComparisonInput {
  medicine: Medicine;
  salts: string[];
  rxStatus: RxStatus;
  prices: Price[];
  platforms: Platform[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildComparison({ medicine, salts, rxStatus, prices, platforms }: ComparisonInput): Comparison {
  const activePlatforms = new Map(platforms.filter((p) => p.isActive !== false).map((p) => [p.id, p]));

  const rows = prices
    .filter((price) => activePlatforms.has(price.platformId))
    .map((price): PlatformPrice => {
      const platform = activePlatforms.get(price.platformId)!;
      return {
        platform: { id: platform.id, name: platform.platformName, slug: platform.platformSlug },
        mrp: price.mrp,
        sellingPrice: price.sellingPrice,
        discountPct: price.mrp > 0 ? Math.max(0, round2(((price.mrp - price.sellingPrice) / price.mrp) * 100)) : 0,
        packSize: price.packSize,
        deliveryEta: price.deliveryEta,
        priceUpdatedAt: price.fetchedAt,
        sourceUrl: price.sourceUrl,
        isCheapest: false,
        inStock: price.inStock !== false
      };
    })
    .sort((a, b) => a.sellingPrice - b.sellingPrice);

  // Only something you can actually buy counts as cheapest or as a saving.
  const available = rows.filter((row) => row.inStock);
  if (available.length > 0) available[0].isCheapest = true;
  const highest = available.length > 0 ? available[available.length - 1].sellingPrice : 0;

  return {
    medicine: {
      id: medicine.id,
      name: medicine.medicineName,
      brand: medicine.brandName,
      manufacturer: medicine.manufacturer,
      dosageForm: medicine.dosageForm,
      strength: medicine.strength,
      useCase: medicine.useCase,
      salts,
      rxStatus,
      rxRequired: rxStatus === 'rx_required'
    },
    prices: rows,
    savingsVsHighest: available.length > 0 ? round2(highest - available[0].sellingPrice) : 0
  };
}

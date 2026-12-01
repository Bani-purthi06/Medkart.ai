import type { PlatformPrice } from '@medcompare/normalization-output-service';

import { computeRankScore } from './scoring/rank-score';

export interface RankOptions {
  now?: Date;
  // Keyed by platform slug.
  anomalyScores?: Record<string, number>;
  trustScores?: Record<string, number>;
}

// Best first; equal scores fall back to the lower price.
export function rankPrices(prices: PlatformPrice[], options: RankOptions = {}): PlatformPrice[] {
  if (prices.length === 0) return [];
  const now = (options.now ?? new Date()).getTime();
  const buyable = prices.filter((p) => p.inStock);
  const cheapest = Math.min(...(buyable.length ? buyable : prices).map((p) => p.sellingPrice));

  return prices
    .map((price) => {
      const updated = price.priceUpdatedAt ? new Date(price.priceUpdatedAt).getTime() : NaN;
      return {
        ...price,
        rankScore: computeRankScore({
          price: price.sellingPrice,
          cheapestPrice: cheapest,
          trustScore: options.trustScores?.[price.platform.slug],
          anomalyScore: options.anomalyScores?.[price.platform.slug],
          priceAgeHours: Number.isFinite(updated) ? (now - updated) / 3_600_000 : undefined,
          inStock: price.inStock,
          deliveryEta: price.deliveryEta
        })
      };
    })
    .sort((a, b) => b.rankScore - a.rankScore || b.discountPct - a.discountPct || a.sellingPrice - b.sellingPrice);
}

export { computeRankScore, deliveryDays, type RankInput } from './scoring/rank-score';
export { RANKING_WEIGHTS } from './policies/weights';

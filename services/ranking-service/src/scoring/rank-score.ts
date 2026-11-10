import { RANKING_WEIGHTS as W } from '../policies/weights';

export interface RankInput {
  price: number;
  cheapestPrice: number;
  trustScore?: number;
  anomalyScore?: number;
  priceAgeHours?: number;
}

export function computeRankScore(input: RankInput): number {
  const pricePenalty = input.cheapestPrice > 0 ? Math.max(0, (input.price - input.cheapestPrice) / input.cheapestPrice) : 0;
  const anomalyPenalty = Math.min(1, Math.max(0, (input.anomalyScore ?? 0) / 100));
  const staleness = Math.min(1, Math.max(0, ((input.priceAgeHours ?? 0) - W.FRESH_HOURS) / W.STALE_RAMP_HOURS));

  const score =
    (input.trustScore ?? W.DEFAULT_TRUST) -
    Math.min(1, pricePenalty) * W.pricePenalty -
    anomalyPenalty * W.anomalyPenalty -
    staleness * W.stalenessPenalty;
  return Math.round(Math.min(100, Math.max(0, score)));
}

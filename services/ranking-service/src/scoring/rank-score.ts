import { RANKING_WEIGHTS as W } from '../policies/weights';

export interface RankInput {
  price: number;
  cheapestPrice: number;
  trustScore?: number;
  anomalyScore?: number;
  priceAgeHours?: number;
  inStock?: boolean;
  deliveryEta?: string;
}

// Rough days to delivery from text such as "Today", "Tomorrow" or "2-3 days". Unknown is null.
export function deliveryDays(eta: string | undefined): number | null {
  if (!eta) return null;
  if (/today|same day|hour|min/i.test(eta)) return 0;
  if (/tomorrow|next day/i.test(eta)) return 1;
  const days = eta.match(/(\d+)\s*day/i);
  return days ? Number(days[1]) : null;
}

export function computeRankScore(input: RankInput): number {
  const pricePenalty = input.cheapestPrice > 0 ? Math.max(0, (input.price - input.cheapestPrice) / input.cheapestPrice) : 0;
  const anomalyPenalty = Math.min(1, Math.max(0, (input.anomalyScore ?? 0) / 100));
  const staleness = Math.min(1, Math.max(0, ((input.priceAgeHours ?? 0) - W.FRESH_HOURS) / W.STALE_RAMP_HOURS));

  const score =
    (input.trustScore ?? W.DEFAULT_TRUST) -
    Math.min(1, pricePenalty) * W.pricePenalty -
    anomalyPenalty * W.anomalyPenalty -
    staleness * W.stalenessPenalty -
    Math.min(1, (deliveryDays(input.deliveryEta) ?? 0) / W.SLOW_DELIVERY_DAYS) * W.deliveryPenalty -
    (input.inStock === false ? W.outOfStockPenalty : 0);
  return Math.round(Math.min(100, Math.max(0, score)));
}

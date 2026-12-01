// Points taken off a 0-100 score. Price matters most; stale or suspicious prices are pushed down.
export const RANKING_WEIGHTS = {
  // Full penalty when a price is 100% above the cheapest.
  pricePenalty: 30,
  // Full penalty when the anomaly detector (Phase 4) scores 100.
  anomalyPenalty: 20,
  // Full penalty once a price is FRESH_HOURS + STALE_RAMP_HOURS old.
  stalenessPenalty: 10,
  // Full penalty at SLOW_DELIVERY_DAYS or more.
  deliveryPenalty: 5,
  SLOW_DELIVERY_DAYS: 5,
  // Out-of-stock listings fall to the bottom.
  outOfStockPenalty: 60,
  FRESH_HOURS: 24,
  STALE_RAMP_HOURS: 48,
  // Used until per-platform trust scores exist.
  DEFAULT_TRUST: 100
} as const;

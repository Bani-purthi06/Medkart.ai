// 0-100, from facts we actually hold: how widely it is listed, whether the maker is known, open price flags.
export function trustScore(input: { platformCount: number; hasManufacturer: boolean; hasOpenAnomaly: boolean }): number {
  const score = 55 + Math.min(input.platformCount, 5) * 7 + (input.hasManufacturer ? 10 : 0) - (input.hasOpenAnomaly ? 25 : 0);
  return Math.max(0, Math.min(100, score));
}

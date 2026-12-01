import { unitsInPack } from '../anomaly/nppa-reference/units';
import { isTrueSubstitute, type SubstituteInput } from './salt-match';
import { trustScore } from './trust-score';

export interface SubstituteCandidate extends SubstituteInput {
  manufacturer: string | null;
  prices: { sellingPrice: number; packSize: string | null; inStock: boolean }[];
  hasOpenAnomaly?: boolean;
}

export interface Substitute {
  medicineId: number;
  medicineName: string;
  manufacturer: string | null;
  saltMatchPct: 100;
  trustScore: number;
  unitPrice: number;
  savingsPerUnit: number;
  savingsPct: number;
  explanation: string;
}

export function cheapestUnitPrice(prices: SubstituteCandidate['prices']): number | null {
  const values = prices.filter((p) => p.inStock).flatMap((p) => {
    const units = unitsInPack(p.packSize) ?? (p.packSize ? 1 : null);
    return units ? [p.sellingPrice / units] : [];
  });
  return values.length ? Math.min(...values) : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function rankSubstitutes(reference: SubstituteCandidate, candidates: SubstituteCandidate[]): Substitute[] {
  const referencePrice = cheapestUnitPrice(reference.prices);
  if (referencePrice === null) return [];

  return candidates
    .filter((candidate) => isTrueSubstitute(reference, candidate))
    .flatMap((candidate) => {
      const unitPrice = cheapestUnitPrice(candidate.prices);
      if (unitPrice === null || unitPrice >= referencePrice) return [];
      const savingsPct = Math.round(((referencePrice - unitPrice) / referencePrice) * 100);
      const trust = trustScore({
        platformCount: candidate.prices.length,
        hasManufacturer: Boolean(candidate.manufacturer),
        hasOpenAnomaly: candidate.hasOpenAnomaly ?? false
      });
      return [
        {
          medicineId: candidate.id,
          medicineName: candidate.medicineName,
          manufacturer: candidate.manufacturer,
          saltMatchPct: 100 as const,
          trustScore: trust,
          unitPrice: round2(unitPrice),
          savingsPerUnit: round2(referencePrice - unitPrice),
          savingsPct,
          explanation: `Same salt, strength and form. About ${savingsPct}% cheaper per unit, listed on ${candidate.prices.length} platform(s). Ask your pharmacist before switching.`
        }
      ];
    })
    .sort((a, b) => b.trustScore - a.trustScore || b.savingsPct - a.savingsPct);
}

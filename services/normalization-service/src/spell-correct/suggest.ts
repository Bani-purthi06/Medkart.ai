import type { ScoredCandidate } from '../fuzzy/rapidfuzz';

const MIN_SUGGESTION_SCORE = 50;

// "Did you mean" list: near matches that are not already the resolved medicine.
export function suggestionsFrom(hits: ScoredCandidate[], excludeMedicineId: number | null, limit = 3): ScoredCandidate[] {
  return hits.filter((hit) => hit.medicineId !== excludeMedicineId && hit.score >= MIN_SUGGESTION_SCORE).slice(0, limit);
}

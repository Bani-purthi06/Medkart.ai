import { listMatchCandidates, type MatchCandidate } from '@medcompare/persistence-service';

import { buildIndex, CONFIDENCE, searchIndex, type ScoredCandidate } from './fuzzy/rapidfuzz';
import { suggestionsFrom } from './spell-correct/suggest';

export type MatchStatus = 'matched' | 'low_confidence' | 'no_match';

export interface MedicineResolution {
  status: MatchStatus;
  medicineId: number | null;
  matchedText: string | null;
  score: number;
  // Other medicines that matched nearly as well, e.g. "paracetamol" fits both the 500 and 650 tablets.
  alternatives: ScoredCandidate[];
  // "Did you mean" spelling suggestions, filled when the match is weak or missing.
  suggestions: ScoredCandidate[];
}

const AMBIGUITY_WINDOW = 5;
const CANDIDATE_TTL_MS = 5 * 60 * 1000;

let cache: { at: number; candidates: MatchCandidate[] } | null = null;

async function loadCandidates(): Promise<MatchCandidate[]> {
  if (!cache || Date.now() - cache.at > CANDIDATE_TTL_MS) {
    cache = { at: Date.now(), candidates: await listMatchCandidates() };
  }
  return cache.candidates;
}

export function clearCandidateCache(): void {
  cache = null;
}

export function resolveMedicineFrom(query: string, candidates: MatchCandidate[]): MedicineResolution {
  const hits = searchIndex(buildIndex(candidates), query);
  const best = hits[0];

  if (!best || best.score < CONFIDENCE.LOW_CONFIDENCE) {
    return { status: 'no_match', medicineId: null, matchedText: best?.text ?? null, score: best?.score ?? 0, alternatives: [], suggestions: suggestionsFrom(hits, null) };
  }

  const status: MatchStatus = best.score >= CONFIDENCE.AUTO_ACCEPT ? 'matched' : 'low_confidence';
  return {
    status,
    medicineId: best.medicineId,
    matchedText: best.text,
    score: best.score,
    alternatives: hits.slice(1).filter((hit) => best.score - hit.score <= AMBIGUITY_WINDOW),
    suggestions: status === 'matched' ? [] : suggestionsFrom(hits, best.medicineId)
  };
}

export async function resolveMedicine(query: string): Promise<MedicineResolution> {
  return resolveMedicineFrom(query, await loadCandidates());
}

export { canonicalize } from './canonicalization/canonicalize';
export { CONFIDENCE } from './fuzzy/rapidfuzz';
export { formatSalt, saltsForMedicine } from './salt-mapper';

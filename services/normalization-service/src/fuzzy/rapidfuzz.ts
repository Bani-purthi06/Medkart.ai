import Fuse from 'fuse.js';

import type { MatchCandidate } from '@medcompare/persistence-service';

import { canonicalize } from '../canonicalization/canonicalize';

export const CONFIDENCE = { AUTO_ACCEPT: 90, LOW_CONFIDENCE: 70 } as const;

export interface ScoredCandidate {
  medicineId: number;
  text: string;
  score: number;
}

type IndexedCandidate = MatchCandidate & { canonical: string };

export function buildIndex(candidates: MatchCandidate[]): Fuse<IndexedCandidate> {
  const indexed = candidates.map((candidate) => ({ ...candidate, canonical: canonicalize(candidate.text) }));
  return new Fuse(indexed, { keys: ['canonical'], includeScore: true, threshold: 0.6, ignoreLocation: true });
}

// Best score per medicine, highest first. Fuse reports 0 = perfect, so flip to 0-100.
export function searchIndex(index: Fuse<IndexedCandidate>, query: string, limit = 5): ScoredCandidate[] {
  const best = new Map<number, ScoredCandidate>();
  for (const hit of index.search(canonicalize(query))) {
    const score = Math.round((1 - (hit.score ?? 1)) * 100);
    const current = best.get(hit.item.medicineId);
    if (!current || score > current.score) {
      best.set(hit.item.medicineId, { medicineId: hit.item.medicineId, text: hit.item.text, score });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

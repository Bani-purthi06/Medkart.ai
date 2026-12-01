import { upsertAnomaly, type AnomalyStatus } from '@medcompare/persistence-service';

import type { AnomalyResult } from './detect';

// Flagged prices go to the admin review queue; nothing is acted on automatically beyond ranking.
export async function queueForReview(
  medicineId: number,
  platformId: number,
  sellingPrice: number,
  result: AnomalyResult
): Promise<AnomalyStatus> {
  return upsertAnomaly({
    medicineId,
    platformId,
    sellingPrice,
    score: result.score,
    aboveCeiling: result.aboveCeiling,
    explanation: result.explanation ?? '',
    contributions: result.contributions
  });
}

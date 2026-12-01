import type { NextFunction, Request, Response } from 'express';

import { track } from '@medcompare/analytics-service';
import { resolveMedicine } from '@medcompare/normalization-service';
import { getMedicineById, logNormalization } from '@medcompare/persistence-service';

import { comparisonFor } from '../orchestrators/comparison';

export async function compareMedicineController(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = String(req.params.medicineName).trim();
    const resolution = await resolveMedicine(query);
    // Anything short of a confident match is kept for review.
    if (resolution.status !== 'matched') {
      logNormalization(query, resolution.medicineId, resolution.status, resolution.score).catch(() => undefined);
    }

    const medicine = resolution.medicineId === null ? null : await getMedicineById(resolution.medicineId);
    if (!medicine) {
      res.status(404).json({
        error: { code: 'not_found', message: `Medicine not found for ${query}` },
        message: `Medicine not found for ${query}`,
        suggestions: resolution.suggestions
      });
      return;
    }

    const { source, data } = await comparisonFor(medicine);
    track({ type: 'compare_view', userId: req.auth!.userId, orgId: req.auth!.orgId, medicineId: medicine.id });
    res.json({
      source,
      match: {
        query,
        status: resolution.status,
        matchedText: resolution.matchedText,
        score: resolution.score,
        alternatives: resolution.alternatives,
        suggestions: resolution.suggestions
      },
      data
    });
  } catch (error) {
    next(error);
  }
}

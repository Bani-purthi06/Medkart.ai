import { Router } from 'express';
import { z } from 'zod';

import { track } from '@medcompare/analytics-service';
import { consult, defaultClassifier } from '@medcompare/symptom-consult-service';

import { authenticate } from '../middleware/auth.middleware';
import { handler, limiter } from '../middleware/http';
import { summaries } from '../orchestrators/medicine-view';

export const conditionRoutes = Router();

const body = z.object({
  symptoms: z.string().trim().min(3).max(500),
  age: z.number().int().min(0).max(120),
  pregnantOrBreastfeeding: z.boolean().optional(),
  durationDays: z.number().int().min(0).max(365).optional()
});

conditionRoutes.post(
  '/condition/search',
  authenticate,
  limiter(40),
  handler(async (req, res) => {
    const input = body.parse(req.body);
    const result = await consult(input, { medicines: () => summaries(), classifier: defaultClassifier() });
    // The symptom text is health data and is deliberately not stored or logged.
    track({ type: 'symptom_search', userId: req.auth!.userId, orgId: req.auth!.orgId });
    res.json(result);
  })
);

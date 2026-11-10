import { Router } from 'express';

import { compareMedicineController } from '../controllers/compare.controller';
import { authenticate } from '../middleware/auth.middleware';

export const compareRoutes = Router();

compareRoutes.get('/compare/:medicineName', authenticate, compareMedicineController);

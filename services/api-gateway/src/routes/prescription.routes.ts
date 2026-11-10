import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';

import { createPrescription, getPrescriptionForUser } from '@medcompare/persistence-service';

import { authenticate } from '../middleware/auth.middleware';
import { enqueuePrescription } from '../orchestrators/prescription-pipeline';

export const prescriptionRoutes = Router();

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

class UnsupportedImageError extends Error {}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, accept) =>
    ALLOWED_TYPES.has(file.mimetype) ? accept(null, true) : accept(new UnsupportedImageError('Only PNG, JPEG or WebP images are accepted'))
});

const acceptImage: RequestHandler = (req, res, next) => {
  upload.single('image')(req, res, (error: unknown) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const tooBig = error.code === 'LIMIT_FILE_SIZE';
      res.status(tooBig ? 413 : 400).json({ message: tooBig ? 'Image must be 5 MB or smaller' : error.message });
      return;
    }
    if (error instanceof UnsupportedImageError) {
      res.status(415).json({ message: error.message });
      return;
    }
    next(error);
  });
};

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many uploads, try again later' }
});

function handler(fn: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

async function prescriptionView(id: number, userId: number) {
  const found = await getPrescriptionForUser(id, userId);
  if (!found) return null;
  const { prescription: p, items } = found;
  const parsedLines = new Set(items.map((item) => item.rawLine));
  return {
    id: p.id,
    status: p.status,
    createdAt: p.createdAt,
    error: p.error,
    ocr: { provider: p.ocrProvider, confidence: p.ocrConfidence },
    text: { raw: p.rawText, cleaned: p.cleanedText },
    items: items.map(({ medicineId, medicineName, matchStatus, matchScore, id: _id, ...item }) => ({
      ...item,
      match: { status: matchStatus, score: matchScore, medicineId, medicineName }
    })),
    unparsedLines: (p.cleanedText ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !parsedLines.has(l))
  };
}

const parseId = (value: unknown) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

prescriptionRoutes.post(
  '/prescriptions',
  authenticate,
  uploadLimiter,
  acceptImage,
  handler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ message: "No image file provided (form field name: 'image')" });
      return;
    }
    const id = await createPrescription(req.auth!.userId);
    void enqueuePrescription(id, req.file.buffer, req.file.mimetype);
    res.status(202).json({ id, status: 'uploaded', statusUrl: `/prescriptions/${id}/status`, resultUrl: `/prescriptions/${id}` });
  })
);

prescriptionRoutes.get(
  '/prescriptions/:id',
  authenticate,
  handler(async (req, res) => {
    const id = parseId(req.params.id);
    const view = id === null ? null : await prescriptionView(id, req.auth!.userId);
    if (!view) {
      res.status(404).json({ message: 'Prescription not found' });
      return;
    }
    res.json(view);
  })
);

prescriptionRoutes.get(
  '/prescriptions/:id/status',
  authenticate,
  handler(async (req, res) => {
    const id = parseId(req.params.id);
    const found = id === null ? null : await getPrescriptionForUser(id, req.auth!.userId);
    if (!found) {
      res.status(404).json({ message: 'Prescription not found' });
      return;
    }
    res.json({ id: found.prescription.id, status: found.prescription.status });
  })
);

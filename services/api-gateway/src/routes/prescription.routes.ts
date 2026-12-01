import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';

import { checkInteractions, INTERACTION_DISCLAIMER } from '@medcompare/ai-enrichment-service';
import { track } from '@medcompare/analytics-service';
import {
  createPrescription,
  getMedicineById,
  getPrescriptionForUser,
  listCatalog,
  listPrescriptionsForUser,
  setItemMedicine
} from '@medcompare/persistence-service';

import { authenticate } from '../middleware/auth.middleware';
import { handler, limiter, notFound, pathId } from '../middleware/http';
import { summaryMap } from '../orchestrators/medicine-view';
import { enqueuePrescription } from '../orchestrators/prescription-pipeline';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

class UnsupportedImageError extends Error {}

// The declared type can lie, so the first bytes of the file are checked as well.
export function looksLikeImage(bytes: Buffer): boolean {
  const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp = bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  return png || jpeg || webp;
}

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

async function prescriptionView(id: number, userId: number) {
  const found = await getPrescriptionForUser(id, userId);
  if (!found) return null;
  const { prescription: p, items } = found;
  const parsedLines = new Set(items.map((item) => item.rawLine));
  const confirmed = items.filter((i) => i.medicineId !== null && i.matchStatus === 'matched').map((i) => i.medicineId!);
  const medicines = await summaryMap(items.flatMap((i) => (i.medicineId === null ? [] : [i.medicineId])));
  return {
    id: p.id,
    status: p.status,
    createdAt: p.createdAt,
    error: p.error,
    ocr: { provider: p.ocrProvider, confidence: p.ocrConfidence },
    text: { raw: p.rawText, cleaned: p.cleanedText },
    items: items.map(({ medicineId, medicineName, matchStatus, matchScore, ...item }) => ({
      ...item,
      match: { status: matchStatus, score: matchScore, medicineId, medicineName },
      medicine: medicineId === null ? null : medicines.get(medicineId)
    })),
    unparsedLines: (p.cleanedText ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !parsedLines.has(l)),
    // Only confidently matched medicines are checked; doubtful ones are counted so the user knows.
    interactions: confirmed.length ? await checkInteractions(await listCatalog(confirmed)) : [],
    uncheckedItems: items.length - items.filter((i) => i.matchStatus === 'matched' && i.medicineId !== null).length,
    disclaimer: INTERACTION_DISCLAIMER
  };
}

export function createPrescriptionRoutes(): Router {
  const routes = Router();

  routes.post(
    '/prescriptions',
    authenticate,
    limiter(20),
    acceptImage,
    handler(async (req, res) => {
      if (!req.file) {
        res.status(400).json({ message: "No image file provided (form field name: 'image')" });
        return;
      }
      if (!looksLikeImage(req.file.buffer)) {
        res.status(415).json({ message: 'The file is not a readable PNG, JPEG or WebP image' });
        return;
      }
      const id = await createPrescription(req.auth!.userId);
      void enqueuePrescription(id, req.file.buffer, req.file.mimetype);
      track({ type: 'prescription_upload', userId: req.auth!.userId, orgId: req.auth!.orgId });
      res.status(202).json({ id, status: 'uploaded', statusUrl: `/api/v1/prescriptions/${id}/status`, resultUrl: `/api/v1/prescriptions/${id}` });
    })
  );

  routes.get(
    '/prescriptions',
    authenticate,
    handler(async (req, res) => {
      const list = await listPrescriptionsForUser(req.auth!.userId);
      res.json({ items: list.map((p) => ({ id: p.id, status: p.status, createdAt: p.createdAt })) });
    })
  );

  routes.get(
    '/prescriptions/:id',
    authenticate,
    handler(async (req, res) => {
      const view = await prescriptionView(pathId(req, 'id', 'Prescription'), req.auth!.userId);
      if (!view) throw notFound('Prescription');
      res.json(view);
    })
  );

  routes.get(
    '/prescriptions/:id/status',
    authenticate,
    handler(async (req, res) => {
      const found = await getPrescriptionForUser(pathId(req, 'id', 'Prescription'), req.auth!.userId);
      if (!found) throw notFound('Prescription');
      res.json({ id: found.prescription.id, status: found.prescription.status });
    })
  );

  routes.patch(
    '/prescriptions/:id/items/:itemId',
    authenticate,
    handler(async (req, res) => {
      const id = pathId(req, 'id', 'Prescription');
      const itemId = pathId(req, 'itemId', 'Item');
      const { medicineId } = z.object({ medicineId: z.number().int().positive() }).parse(req.body);
      if (!(await getMedicineById(medicineId))) throw notFound('Medicine');
      if (!(await setItemMedicine(id, itemId, req.auth!.userId, medicineId))) throw notFound('Item');
      res.json(await prescriptionView(id, req.auth!.userId));
    })
  );

  return routes;
}

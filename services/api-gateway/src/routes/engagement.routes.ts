// Watchlist, alerts, refill reminders and click-out tracking. Every query is scoped to the signed-in user.
import { Router } from 'express';
import { z } from 'zod';

import { checkPriceAlerts } from '@medcompare/alerts-service';
import { clickSavings, track } from '@medcompare/analytics-service';
import { pharmacyLink } from '@medcompare/fetch-service';
import {
  deleteRefill,
  deleteWatch,
  getMedicineById,
  getPricesByMedicineId,
  listAlerts,
  listPlatforms,
  listRefills,
  listWatchlist,
  markAlertRead,
  updateRefill,
  updateWatch,
  upsertRefill,
  upsertWatch
} from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

import { authenticate } from '../middleware/auth.middleware';
import { handler, notFound, pathId } from '../middleware/http';
import { summaryMap } from '../orchestrators/medicine-view';

export const engagementRoutes = Router();

const price = z.number().positive().max(1_000_000);
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d), 'Not a real date');
const intervalDays = z.number().int().min(1).max(365);

async function requireMedicine(id: number) {
  if (!(await getMedicineById(id))) throw notFound('Medicine');
}

// Checks straight away so a target that is already met shows up without waiting for the scheduler.
const checkNow = () => checkPriceAlerts().catch((error) => logger.warn('price check failed', { error: String(error) }));

engagementRoutes.get(
  '/watchlist',
  authenticate,
  handler(async (req, res) => {
    const items = await listWatchlist(req.auth!.userId);
    const medicines = await summaryMap(items.map((i) => i.medicineId));
    res.json({ items: items.map((i) => ({ ...i, medicine: medicines.get(i.medicineId) })) });
  })
);

engagementRoutes.post(
  '/watchlist',
  authenticate,
  handler(async (req, res) => {
    const input = z.object({ medicineId: z.number().int().positive(), targetPrice: price }).parse(req.body);
    await requireMedicine(input.medicineId);
    const id = await upsertWatch(req.auth!.userId, input.medicineId, input.targetPrice);
    await checkNow();
    res.status(201).json({ id });
  })
);

engagementRoutes.patch(
  '/watchlist/:id',
  authenticate,
  handler(async (req, res) => {
    const { targetPrice } = z.object({ targetPrice: price }).parse(req.body);
    if (!(await updateWatch(req.auth!.userId, pathId(req, 'id', 'Watchlist item'), targetPrice))) throw notFound('Watchlist item');
    await checkNow();
    res.status(204).end();
  })
);

engagementRoutes.delete(
  '/watchlist/:id',
  authenticate,
  handler(async (req, res) => {
    if (!(await deleteWatch(req.auth!.userId, pathId(req, 'id', 'Watchlist item')))) throw notFound('Watchlist item');
    res.status(204).end();
  })
);

engagementRoutes.get(
  '/alerts',
  authenticate,
  handler(async (req, res) => {
    const alerts = await listAlerts(req.auth!.userId);
    const medicines = await summaryMap(alerts.map((a) => a.medicineId));
    res.json({ items: alerts.map((a) => ({ ...a, medicine: medicines.get(a.medicineId) })) });
  })
);

engagementRoutes.post(
  '/alerts/:id/read',
  authenticate,
  handler(async (req, res) => {
    if (!(await markAlertRead(req.auth!.userId, pathId(req, 'id', 'Alert')))) throw notFound('Alert');
    res.status(204).end();
  })
);

engagementRoutes.get(
  '/refills',
  authenticate,
  handler(async (req, res) => {
    res.json({ items: await listRefills(req.auth!.userId) });
  })
);

engagementRoutes.post(
  '/refills',
  authenticate,
  handler(async (req, res) => {
    const input = z.object({ medicineId: z.number().int().positive(), intervalDays: intervalDays.default(30), nextReminderOn: isoDate }).parse(req.body);
    await requireMedicine(input.medicineId);
    res.status(201).json({ id: await upsertRefill(req.auth!.userId, input.medicineId, input.intervalDays, input.nextReminderOn) });
  })
);

engagementRoutes.patch(
  '/refills/:id',
  authenticate,
  handler(async (req, res) => {
    const change = z.object({ intervalDays: intervalDays.optional(), nextReminderOn: isoDate.optional(), isActive: z.boolean().optional() }).parse(req.body);
    if (!(await updateRefill(req.auth!.userId, pathId(req, 'id', 'Reminder'), change))) throw notFound('Reminder');
    res.status(204).end();
  })
);

engagementRoutes.delete(
  '/refills/:id',
  authenticate,
  handler(async (req, res) => {
    if (!(await deleteRefill(req.auth!.userId, pathId(req, 'id', 'Reminder')))) throw notFound('Reminder');
    res.status(204).end();
  })
);

// The "go to pharmacy" button: records the click and returns the page to open on that pharmacy's website.
engagementRoutes.post(
  '/track/click',
  authenticate,
  handler(async (req, res) => {
    const { medicineId, platformId } = z.object({ medicineId: z.number().int().positive(), platformId: z.number().int().positive() }).parse(req.body);
    const [medicine, prices, platforms] = await Promise.all([getMedicineById(medicineId), getPricesByMedicineId(medicineId), listPlatforms()]);
    const active = new Set(platforms.filter((p) => p.isActive).map((p) => p.id));
    const listed = prices.filter((p) => active.has(p.platformId));
    const chosen = listed.find((p) => p.platformId === platformId);
    const platform = platforms.find((p) => p.id === platformId);
    if (!medicine || !chosen || !platform) throw notFound('Price');
    const link = pharmacyLink(platform.platformSlug, medicine, chosen.sourceUrl) ?? platform.baseUrl;
    track({
      type: 'click_out',
      userId: req.auth!.userId,
      orgId: req.auth!.orgId,
      medicineId,
      platformId,
      price: chosen.sellingPrice,
      savings: clickSavings(chosen.sellingPrice, listed.filter((p) => p.inStock !== false).map((p) => p.sellingPrice))
    });
    res.json({ url: link && /^https?:\/\//i.test(link) ? link : null });
  })
);

import { Router } from 'express';
import { z } from 'zod';

import { checkInteractions, INTERACTION_DISCLAIMER } from '@medcompare/ai-enrichment-service';
import { track } from '@medcompare/analytics-service';
import { resolveMedicine } from '@medcompare/normalization-service';
import { getMedicineById, getPriceHistory, listCatalog, listWatchlist, mostCompared } from '@medcompare/persistence-service';

import { authenticate } from '../middleware/auth.middleware';
import { handler, notFound, pathId } from '../middleware/http';
import { comparisonFor } from '../orchestrators/comparison';
import { substitutesFor, summaries } from '../orchestrators/medicine-view';

export const medicineRoutes = Router();

const searchQuery = z.object({
  q: z.string().trim().max(100).default(''),
  form: z.string().max(30).optional(),
  inStock: z.enum(['true', 'false']).optional()
});

medicineRoutes.get(
  '/medicines',
  authenticate,
  handler(async (req, res) => {
    const { q, form, inStock } = searchQuery.parse(req.query);
    const all = (await summaries()).filter(
      (m) => (!form || form === 'all' || m.dosageForm.toLowerCase() === form.toLowerCase()) && (inStock !== 'true' || m.inStock)
    );
    const needle = q.toLowerCase();
    let items = needle
      ? all.filter((m) =>
          [m.medicineName, m.brandName, m.strength, ...m.aliases, ...m.salts.map((s) => s.saltName)].join(' ').toLowerCase().includes(needle)
        )
      : all;
    let suggestions: { medicineId: number; text: string; score: number }[] = [];
    if (needle && items.length === 0) {
      // Nothing literally contains the text, so try spelling correction.
      const resolution = await resolveMedicine(q);
      if (resolution.medicineId !== null) items = all.filter((m) => m.id === resolution.medicineId);
      suggestions = resolution.suggestions;
    }
    // Only explicit searches are counted, not every keystroke of the suggestion box.
    if (needle && req.query.track !== 'false') track({ type: 'search', userId: req.auth!.userId, orgId: req.auth!.orgId });
    res.json({ items, suggestions });
  })
);

medicineRoutes.get(
  '/medicines/trending',
  authenticate,
  handler(async (_req, res) => {
    const [all, top] = await Promise.all([summaries(), mostCompared(30, null, 5)]);
    const popular = top.flatMap((t) => all.filter((m) => m.medicineName === t.name));
    res.json({ items: [...popular, ...all.filter((m) => !popular.includes(m))].slice(0, 5) });
  })
);

medicineRoutes.get(
  '/medicines/:id/substitutes',
  authenticate,
  handler(async (req, res) => {
    const id = pathId(req, 'id', 'Medicine');
    if (!(await getMedicineById(id))) throw notFound('Medicine');
    res.json({ items: await substitutesFor(id) });
  })
);

medicineRoutes.get(
  '/medicines/:id',
  authenticate,
  handler(async (req, res) => {
    const id = pathId(req, 'id', 'Medicine');
    const medicine = await getMedicineById(id);
    if (!medicine) throw notFound('Medicine');
    const [{ data }, [summary], history, substitutes, watchlist] = await Promise.all([
      comparisonFor(medicine),
      summaries([id]),
      getPriceHistory(id, 90),
      substitutesFor(id),
      listWatchlist(req.auth!.userId)
    ]);

    // Warns about this medicine in combination with the others the user is tracking.
    const others = watchlist.map((w) => w.medicineId).filter((other) => other !== id);
    const interactions = others.length
      ? (await checkInteractions(await listCatalog([id, ...others]))).filter(
          (i) => i.medicineA === summary.medicineName || i.medicineB === summary.medicineName
        )
      : [];

    const chart = new Map<string, Record<string, string | number>>();
    for (const point of history) {
      const row = chart.get(point.date) ?? { date: point.date };
      row[point.platform] = point.price;
      chart.set(point.date, row);
    }

    track({ type: 'compare_view', userId: req.auth!.userId, orgId: req.auth!.orgId, medicineId: id });
    res.json({
      medicine: summary,
      prices: data.prices.map((p) => {
        const past = history.filter((h) => h.platform === p.platform.name);
        const previous = past.length > 1 ? past[past.length - 2].price : undefined;
        return {
          id: p.platform.id,
          medicineId: id,
          platformName: p.platform.name,
          platformSlug: p.platform.slug,
          mrp: p.mrp,
          sellingPrice: p.sellingPrice,
          discountPct: p.discountPct,
          unitPrice: p.unitPrice,
          packSize: p.packSize,
          deliveryEta: p.deliveryEta,
          inStock: p.inStock,
          fetchedAt: p.priceUpdatedAt,
          sourceUrl: p.sourceUrl,
          deltaPct: previous ? Math.round(((p.sellingPrice - previous) / previous) * 100) : undefined,
          isCheapest: p.isCheapest,
          rankScore: p.rankScore,
          anomaly: p.anomaly
        };
      }),
      nppa: data.nppa,
      savingsVsHighest: data.savingsVsHighest,
      history: [...chart.values()],
      substitutes,
      interactions
    });
  })
);

const checkBody = z
  .object({
    medicineIds: z.array(z.number().int().positive()).max(20).default([]),
    names: z.array(z.string().trim().min(2).max(100)).max(20).default([])
  })
  .refine((b) => b.medicineIds.length + b.names.length >= 1, 'Provide at least one medicine');

medicineRoutes.post(
  '/interactions/check',
  authenticate,
  handler(async (req, res) => {
    const { medicineIds, names } = checkBody.parse(req.body);
    const ids = [...medicineIds];
    const unresolved: { input: string; suggestion: string | null }[] = [];
    for (const name of names) {
      const match = await resolveMedicine(name);
      // A doubtful match is never silently checked as if it were certain.
      if (match.status === 'matched') ids.push(match.medicineId!);
      else unresolved.push({ input: name, suggestion: match.matchedText && match.medicineId ? match.matchedText : null });
    }
    const medicines = ids.length ? await listCatalog([...new Set(ids)]) : [];
    for (const id of medicineIds) if (!medicines.some((m) => m.id === id)) unresolved.push({ input: `medicine #${id}`, suggestion: null });
    res.json({
      interactions: await checkInteractions(medicines),
      checked: medicines.map((m) => ({ id: m.id, medicineName: m.medicineName })),
      unresolved,
      disclaimer: INTERACTION_DISCLAIMER
    });
  })
);

import { Router } from 'express';
import { z } from 'zod';

import { addSource, adminDashboard, decideAnomaly, listAnomalies, listSources, organisationSummary, runFetch, setSourceEnabled } from '@medcompare/admin-service';
import { runAlertJobs } from '@medcompare/alerts-service';
import { createOrganisation } from '@medcompare/auth-service';
import { createCatalogMedicine, getAccount, listOrganisations, listUsers, updateUserAccess } from '@medcompare/persistence-service';
import { clearCandidateCache } from '@medcompare/normalization-service';

import { authenticate, requireRole, tenantScope } from '../middleware/auth.middleware';
import { handler, HttpError, notFound, pathId, requireCurrentAccount } from '../middleware/http';
import { summaries } from '../orchestrators/medicine-view';

export const adminRoutes = Router();
export const orgRoutes = Router();

const days = z.coerce.number().int().min(1).max(365).default(30);

// Organisation portal: aggregated figures for the caller's own organisation only.
orgRoutes.get(
  '/org/summary',
  authenticate,
  requireCurrentAccount,
  tenantScope,
  handler(async (req, res) => {
    if (req.tenantOrgId == null) throw new HttpError(400, 'Choose an organisation with ?orgId=', 'org_required');
    const summary = await organisationSummary(req.tenantOrgId, days.parse(req.query.days));
    if (!summary) throw notFound('Organisation');
    res.json(summary);
  })
);

adminRoutes.use('/admin', authenticate, requireCurrentAccount, requireRole('platform_admin'));

adminRoutes.get(
  '/admin/dashboard',
  handler(async (req, res) => {
    res.json(await adminDashboard(days.parse(req.query.days)));
  })
);

adminRoutes.get(
  '/admin/catalog',
  handler(async (_req, res) => {
    res.json({ items: await summaries() });
  })
);

const text = z.string().trim().min(1).max(100);
adminRoutes.post(
  '/admin/catalog',
  handler(async (req, res) => {
    const input = z
      .object({
        medicineName: text,
        brandName: text,
        saltName: text,
        strength: text,
        dosageForm: text,
        manufacturer: text.optional(),
        useCase: text.optional(),
        isRxOnly: z.boolean().default(true)
      })
      .parse(req.body);
    const id = await createCatalogMedicine(input);
    clearCandidateCache();
    res.status(201).json({ id });
  })
);

adminRoutes.get(
  '/admin/users',
  handler(async (req, res) => {
    res.json({ items: await listUsers(z.string().max(100).default('').parse(req.query.search)) });
  })
);

adminRoutes.patch(
  '/admin/users/:id',
  handler(async (req, res) => {
    const id = pathId(req, 'id', 'User');
    const change = z
      .object({
        active: z.boolean().optional(),
        role: z.enum(['customer', 'org_admin', 'platform_admin']).optional(),
        orgId: z.number().int().positive().nullable().optional()
      })
      .parse(req.body);
    // Stops an admin from locking every administrator out by accident.
    if (id === req.auth!.userId && (change.active === false || (change.role && change.role !== 'platform_admin'))) {
      throw new HttpError(400, 'You cannot deactivate or demote your own account', 'self_change');
    }
    const account = await getAccount(id);
    if (!account) throw notFound('User');
    const role = change.role ?? account.role;
    const orgId = change.orgId !== undefined ? change.orgId : account.orgId;
    if (role === 'org_admin' && orgId === null) throw new HttpError(400, 'An organisation admin must belong to an organisation', 'org_required');
    await updateUserAccess(id, change);
    res.status(204).end();
  })
);

adminRoutes.get(
  '/admin/organisations',
  handler(async (_req, res) => {
    res.json({ items: await listOrganisations() });
  })
);

adminRoutes.post(
  '/admin/organisations',
  handler(async (req, res) => {
    const input = z.object({ name: text, orgType: z.enum(['insurer', 'hospital', 'other']) }).parse(req.body);
    res.status(201).json(await createOrganisation(input.name, input.orgType));
  })
);

adminRoutes.get(
  '/admin/pharmacy-sources',
  handler(async (_req, res) => {
    res.json({ items: await listSources(), liveFetchEnabled: process.env.LIVE_FETCH_ENABLED === 'true' });
  })
);

adminRoutes.post(
  '/admin/pharmacy-sources',
  handler(async (req, res) => {
    const input = z
      .object({
        name: text,
        slug: z.string().regex(/^[a-z0-9-]{2,40}$/, 'Use lowercase letters, numbers and dashes'),
        baseUrl: z.string().url().regex(/^https:\/\//, 'Must start with https://'),
        fetchMode: z.enum(['static', 'browser']).default('static')
      })
      .parse(req.body);
    res.status(201).json({ id: await addSource(input) });
  })
);

adminRoutes.patch(
  '/admin/pharmacy-sources/:slug',
  handler(async (req, res) => {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    if (!(await setSourceEnabled(String(req.params.slug), enabled))) throw notFound('Pharmacy source');
    res.status(204).end();
  })
);

adminRoutes.post(
  '/admin/pharmacy-sources/fetch',
  handler(async (req, res) => {
    const { medicineId } = z.object({ medicineId: z.number().int().positive() }).parse(req.body);
    const result = await runFetch(medicineId);
    if (result.status === 'not_found') throw notFound('Medicine');
    res.status(result.status === 'disabled' ? 409 : 200).json(result);
  })
);

const anomalyStatus = z.enum(['pending_review', 'confirmed', 'dismissed']);

adminRoutes.get(
  '/admin/anomalies',
  handler(async (req, res) => {
    res.json({ items: await listAnomalies(anomalyStatus.optional().parse(req.query.status)) });
  })
);

adminRoutes.patch(
  '/admin/anomalies/:id',
  handler(async (req, res) => {
    const input = z.object({ status: anomalyStatus, note: z.string().trim().max(500).optional() }).parse(req.body);
    if (!(await decideAnomaly(pathId(req, 'id', 'Anomaly'), input.status, req.auth!.userId, input.note))) throw notFound('Anomaly');
    res.status(204).end();
  })
);

adminRoutes.post(
  '/admin/alerts/run',
  handler(async (_req, res) => {
    res.json(await runAlertJobs());
  })
);

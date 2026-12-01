import { buildReport } from '@medcompare/analytics-service';
import { listAnomalies, listOrganisations, platformCounts } from '@medcompare/persistence-service';

export async function adminDashboard(days = 30) {
  const [counts, report, anomalies] = await Promise.all([platformCounts(), buildReport(null, days), listAnomalies('pending_review', 5)]);
  return { counts, report, anomalies };
}

// Smallest group whose figures are shown, so one member's activity cannot be singled out.
export const MIN_REPORTING_GROUP = 5;

export async function organisationSummary(orgId: number, days = 30) {
  const organisation = (await listOrganisations()).find((o) => o.id === orgId);
  if (!organisation) return null;
  if (organisation.members < MIN_REPORTING_GROUP) {
    return { organisation, report: null, note: `Reports appear once the organisation has at least ${MIN_REPORTING_GROUP} members, to protect individual privacy.` };
  }
  const report = await buildReport(orgId, days);
  // Medicine names could reveal a member's condition, so organisations get totals only.
  return { organisation, report: { ...report, mostCompared: [] }, note: null };
}

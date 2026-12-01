import { dailyEventCounts, eventTotals, mostCompared, type AnalyticsEventType } from '@medcompare/persistence-service';

import { conversionRate } from './conversion';

export interface Report {
  days: number;
  traffic: { activeUsers: number; searches: number; comparisonViews: number; clickOuts: number; prescriptionUploads: number; symptomSearches: number };
  conversionRatePct: number;
  totalSavings: number;
  daily: { day: string; searches: number; comparisonViews: number; clickOuts: number }[];
  mostCompared: { name: string; count: number }[];
}

// orgId null reports across the whole platform; a number restricts everything to that organisation's members.
export async function buildReport(orgId: number | null, days = 30): Promise<Report> {
  const [totals, daily, top] = await Promise.all([eventTotals(days, orgId), dailyEventCounts(days, orgId), mostCompared(days, orgId)]);
  const of = (type: AnalyticsEventType) => totals.byType.find((t) => t.type === type);
  const byDay = new Map<string, Report['daily'][number]>();
  for (const row of daily) {
    const day = byDay.get(row.day) ?? { day: row.day, searches: 0, comparisonViews: 0, clickOuts: 0 };
    if (row.type === 'search') day.searches = row.events;
    if (row.type === 'compare_view') day.comparisonViews = row.events;
    if (row.type === 'click_out') day.clickOuts = row.events;
    byDay.set(row.day, day);
  }
  const clickOuts = of('click_out')?.events ?? 0;
  const views = of('compare_view')?.events ?? 0;
  return {
    days,
    traffic: {
      activeUsers: totals.activeUsers,
      searches: of('search')?.events ?? 0,
      comparisonViews: views,
      clickOuts,
      prescriptionUploads: of('prescription_upload')?.events ?? 0,
      symptomSearches: of('symptom_search')?.events ?? 0
    },
    conversionRatePct: conversionRate(clickOuts, views),
    totalSavings: Math.round((of('click_out')?.savings ?? 0) * 100) / 100,
    daily: [...byDay.values()],
    mostCompared: top
  };
}

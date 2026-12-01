// Shapes catalogue data the way the web app consumes it.
import { findCeiling, rankSubstitutes, type SubstituteCandidate } from '@medcompare/ai-enrichment-service';
import { dailyLowestPrices, listAnomalies, listCatalog, listCeilings, type CatalogEntry, type Ceiling } from '@medcompare/persistence-service';

export function toSummary(entry: CatalogEntry, ceilings: Ceiling[], trends: Map<number, number[]>) {
  const ceiling = findCeiling(entry, ceilings);
  const available = entry.prices.filter((p) => p.inStock).map((p) => Number(p.sellingPrice));
  return {
    id: entry.id,
    medicineName: entry.medicineName,
    brandName: entry.brandName,
    dosageForm: entry.dosageForm ?? '',
    strength: entry.strength ?? '',
    manufacturer: entry.manufacturer ?? '',
    isRxOnly: entry.isRxOnly,
    useCase: entry.useCase ?? undefined,
    aliases: entry.aliases,
    salts: entry.salts,
    nppaCeiling: ceiling?.ceilingPerUnit,
    nppaIsSample: ceiling ? ceiling.isSample : undefined,
    lowestPrice: available.length ? Math.min(...available) : null,
    inStock: available.length > 0,
    trend7d: trends.get(entry.id) ?? []
  };
}

export type MedicineSummary = ReturnType<typeof toSummary>;

export async function summaries(ids?: number[]): Promise<MedicineSummary[]> {
  const [entries, ceilings, trends] = await Promise.all([listCatalog(ids), listCeilings(), dailyLowestPrices(7)]);
  return entries.map((entry) => toSummary(entry, ceilings, trends));
}

export async function summaryMap(ids: number[]): Promise<Map<number, MedicineSummary>> {
  return new Map((ids.length ? await summaries([...new Set(ids)]) : []).map((m) => [m.id, m]));
}

export async function substitutesFor(medicineId: number) {
  const [entries, anomalies] = await Promise.all([listCatalog(), listAnomalies(undefined, 500)]);
  const flagged = new Set(anomalies.filter((a) => a.status !== 'dismissed').map((a) => a.medicineId));
  const candidates: SubstituteCandidate[] = entries.map((e) => ({
    ...e,
    prices: e.prices.map((p) => ({ sellingPrice: Number(p.sellingPrice), packSize: p.packSize, inStock: p.inStock })),
    hasOpenAnomaly: flagged.has(e.id)
  }));
  const reference = candidates.find((c) => c.id === medicineId);
  if (!reference) return [];
  const ranked = rankSubstitutes(reference, candidates);
  const medicines = await summaryMap(ranked.map((r) => r.medicineId));
  return ranked.map((r) => ({
    id: r.medicineId,
    medicine: medicines.get(r.medicineId)!,
    trustScore: r.trustScore,
    saltMatchPct: r.saltMatchPct,
    unitPrice: r.unitPrice,
    savingsPct: r.savingsPct,
    explanation: r.explanation
  }));
}

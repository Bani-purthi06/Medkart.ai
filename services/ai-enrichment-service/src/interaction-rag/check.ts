import { findInteractions, getCachedWarning, listSaltNames, saveWarning, type InteractionRecord } from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

import { openAiWarningGenerator, templateWarning, type WarningGenerator } from './generator';
import { guardrailViolations } from './safety-guardrails';

export const INTERACTION_DISCLAIMER =
  'This checks only a limited list of known combinations. Finding nothing does not mean the medicines are safe together. Always ask your doctor or pharmacist.';

export interface CheckedMedicine {
  id: number;
  medicineName: string;
  salts: { id: number; saltName: string }[];
}

export interface InteractionWarning {
  id: string;
  medicineA: string;
  medicineB: string;
  severity: 'low' | 'moderate' | 'high';
  summary: string;
  source: string;
  verified: boolean;
}

export interface InteractionDeps {
  find: (saltIds: number[]) => Promise<InteractionRecord[]>;
  saltNames: () => Promise<string[]>;
  cached: (id: number, generator: string) => Promise<string | null>;
  save: (id: number, generator: string, warning: string) => Promise<void>;
  generator: WarningGenerator | null;
}

const defaultDeps = (): InteractionDeps => ({
  find: findInteractions,
  saltNames: listSaltNames,
  cached: getCachedWarning,
  save: saveWarning,
  generator: process.env.OPENAI_API_KEY ? openAiWarningGenerator() : null
});

async function wording(record: InteractionRecord, deps: InteractionDeps): Promise<string> {
  const generator = deps.generator;
  if (!generator) return templateWarning(record);
  try {
    const cached = await deps.cached(record.id, generator.name);
    if (cached) return cached;
    const text = await generator.generate(record);
    const problems = guardrailViolations(text, {
      severity: record.severity,
      pair: [record.saltA, record.saltB],
      allSaltNames: await deps.saltNames()
    });
    if (problems.length > 0) {
      logger.warn('interaction wording rejected by guardrail', { interactionId: record.id, problems });
      return templateWarning(record);
    }
    await deps.save(record.id, generator.name, text);
    return text;
  } catch (error) {
    logger.warn('interaction wording failed; using template', { error: error instanceof Error ? error.message : String(error) });
    return templateWarning(record);
  }
}

const SEVERITY_ORDER = { high: 0, moderate: 1, low: 2 };

export async function checkInteractions(medicines: CheckedMedicine[], deps: InteractionDeps = defaultDeps()): Promise<InteractionWarning[]> {
  const unique = [...new Map(medicines.map((m) => [m.id, m])).values()];
  const warnings: InteractionWarning[] = [];

  // The same ingredient taken twice under different names is a common, avoidable overdose risk.
  for (let i = 0; i < unique.length; i++) {
    for (let j = i + 1; j < unique.length; j++) {
      const shared = unique[i].salts.filter((s) => unique[j].salts.some((o) => o.id === s.id));
      if (shared.length > 0) {
        const names = shared.map((s) => s.saltName).join(', ');
        warnings.push({
          id: `duplicate-${unique[i].id}-${unique[j].id}`,
          medicineA: unique[i].medicineName,
          medicineB: unique[j].medicineName,
          severity: 'moderate',
          summary: `Both contain ${names}, so taking them together may give more of it than intended. Please consult your doctor or pharmacist.`,
          source: 'Same ingredient check',
          verified: true
        });
      }
    }
  }

  const records = await deps.find([...new Set(unique.flatMap((m) => m.salts.map((s) => s.id)))]);
  for (const record of records) {
    const first = unique.filter((m) => m.salts.some((s) => s.id === record.saltAId));
    const second = unique.filter((m) => m.salts.some((s) => s.id === record.saltBId));
    const pair = first.flatMap((a) => second.filter((b) => b.id !== a.id).map((b) => [a, b] as const))[0];
    if (!pair) continue;
    warnings.push({
      id: `interaction-${record.id}`,
      medicineA: pair[0].medicineName,
      medicineB: pair[1].medicineName,
      severity: record.severity,
      summary: (await wording(record, deps)) + (record.isSample ? ' (Sample data: not yet verified by a pharmacist.)' : ''),
      source: record.source,
      verified: !record.isSample
    });
  }
  return warnings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

import { logger } from '@medcompare/shared-utils';

import { findRedFlags } from './critical-symptoms/red-flags';
import { CONSULT_DISCLAIMER, vulnerabilityReasons, type PatientContext } from './guards/vulnerable';
import { CONDITIONS, matchConditions, otcOptionsFor, type OtcCandidate } from './otc-policy/conditions';
import { openAiClassifier, type ConditionClassifier } from './prompts/classify';

export type ConsultOutcome = 'emergency' | 'see_doctor' | 'self_care';

export interface ConsultResult<T extends OtcCandidate> {
  outcome: ConsultOutcome;
  message: string;
  redFlags: string[];
  conditions: { id: string; label: string; selfCare: string[]; seeDoctorAfterDays: number }[];
  otcOptions: T[];
  disclaimer: string;
}

export interface ConsultDeps<T extends OtcCandidate> {
  medicines: () => Promise<T[]>;
  classifier: ConditionClassifier | null;
}

export function defaultClassifier(): ConditionClassifier | null {
  return process.env.OPENAI_API_KEY ? openAiClassifier() : null;
}

const result = <T extends OtcCandidate>(partial: Partial<ConsultResult<T>> & Pick<ConsultResult<T>, 'outcome' | 'message'>): ConsultResult<T> => ({
  redFlags: [],
  conditions: [],
  otcOptions: [],
  disclaimer: CONSULT_DISCLAIMER,
  ...partial
});

export async function consult<T extends OtcCandidate>(
  input: PatientContext & { symptoms: string },
  deps: ConsultDeps<T>
): Promise<ConsultResult<T>> {
  // Red flags are checked first: nothing else runs, and no model is called.
  const redFlags = findRedFlags(input.symptoms);
  if (redFlags.length > 0) {
    return result({
      outcome: 'emergency',
      redFlags: redFlags.map((f) => f.label),
      message: `Your description mentions ${redFlags.map((f) => f.label).join(', ')}. Please see a doctor or go to the nearest emergency department now, or call 112. We will not suggest medicines for this.`
    });
  }

  const reasons = vulnerabilityReasons(input, input.symptoms);
  if (reasons.length > 0) {
    return result({ outcome: 'see_doctor', message: `Please see a doctor: ${reasons.join('; ')}.` });
  }

  let matched = matchConditions(input.symptoms);
  if (matched.length === 0 && deps.classifier) {
    try {
      const ids = new Set(await deps.classifier(input.symptoms));
      matched = CONDITIONS.filter((c) => ids.has(c.id));
    } catch (error) {
      logger.warn('symptom classification failed', { error: error instanceof Error ? error.message : String(error) });
    }
  }
  if (matched.length === 0) {
    return result({ outcome: 'see_doctor', message: 'We could not safely match this to a minor condition. Please speak to a doctor or pharmacist.' });
  }

  const conditions = matched.map((c) => ({ id: c.id, label: c.label, selfCare: c.selfCare, seeDoctorAfterDays: c.maxDays }));
  const tooLong = matched.filter((c) => (input.durationDays ?? 0) > c.maxDays);
  if (tooLong.length > 0) {
    return result({
      outcome: 'see_doctor',
      conditions,
      message: `Symptoms lasting ${input.durationDays} days are longer than expected for ${tooLong.map((c) => c.label.toLowerCase()).join(', ')}. Please see a doctor.`
    });
  }

  const medicines = await deps.medicines();
  const options = new Map<number, T>();
  for (const condition of matched) for (const m of otcOptionsFor(condition, medicines)) options.set(m.id, m);
  return result({
    outcome: 'self_care',
    conditions,
    otcOptions: [...options.values()],
    message: `This sounds like ${matched.map((c) => c.label.toLowerCase()).join(' and ')}. Self-care may help; see a doctor if it does not improve.`
  });
}

export { findRedFlags } from './critical-symptoms/red-flags';
export { matchConditions, otcOptionsFor, CONDITIONS } from './otc-policy/conditions';
export { CONSULT_DISCLAIMER } from './guards/vulnerable';
export type { ConditionClassifier } from './prompts/classify';

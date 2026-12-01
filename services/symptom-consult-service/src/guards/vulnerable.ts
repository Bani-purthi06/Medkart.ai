export const CONSULT_DISCLAIMER =
  'This is general information, not a diagnosis or a prescription. If symptoms get worse, last longer than expected, or worry you, see a doctor. In an emergency call 112.';

export interface PatientContext {
  age: number;
  pregnantOrBreastfeeding?: boolean;
  durationDays?: number;
}

// Groups for whom even common medicines need a professional's advice.
export function vulnerabilityReasons(context: PatientContext, text: string): string[] {
  const reasons: string[] = [];
  if (context.age < 12) reasons.push('children under 12 should be seen by a doctor before taking medicines');
  if (context.age >= 65) reasons.push('people aged 65 or over should check with a doctor first');
  if (context.pregnantOrBreastfeeding || /pregnan|breast ?feed|expecting a baby/i.test(text)) {
    reasons.push('medicines in pregnancy or breastfeeding need a doctor’s advice');
  }
  if (/\b(baby|infant|newborn|toddler|my child|bachcha|bacha)\b/i.test(text)) reasons.push('symptoms in a child need a doctor’s advice');
  if (/\b(kidney|liver|heart) (disease|failure|problem)|dialysis|transplant|chemo|cancer|blood thinner|warfarin|diabet/i.test(text)) {
    reasons.push('your existing condition or medicines need a doctor’s advice');
  }
  return reasons;
}

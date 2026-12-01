export interface GuardContext {
  severity: 'low' | 'moderate' | 'high';
  pair: [string, string];
  allSaltNames: string[];
}

const DOSE_AMOUNT = /\b\d+(\.\d+)?\s*(mg|mcg|ml|g|tablets?|capsules?|drops?)\b/i;
const CHANGE_ORDER =
  /\b(stop|stopping|discontinue|quit|skip|double|halve|increase|reduce|decrease|lower|change|switch|replace)\b[^.]{0,30}\b(taking|dose|doses|dosage|your medicine|your medication|your tablet|it|them)\b/i;
const CONSULT = /\b(consult|talk to|speak (to|with)|ask|check with|tell|contact|see)\b[^.]{0,60}\b(doctor|pharmacist|physician|healthcare)\b/i;
const FALSE_REASSURANCE = /\b(safe to (take|use|combine)|no (risk|danger|concern)|harmless|nothing to worry)\b/i;

const firstWord = (salt: string) => salt.toLowerCase().split(/\s+/)[0];

// Returns every rule the generated text breaks. An empty list means it may be shown.
export function guardrailViolations(text: string, context: GuardContext): string[] {
  const problems: string[] = [];
  const lower = text.toLowerCase();
  if (text.trim().length < 40 || text.length > 600) problems.push('length');
  if (!CONSULT.test(text)) problems.push('missing_consult_advice');
  if (DOSE_AMOUNT.test(text)) problems.push('dose_amount');
  // "Do not stop ... without talking to your doctor" is still an instruction about dosing, so it is rejected too.
  if (CHANGE_ORDER.test(text)) problems.push('medication_change_instruction');
  if (FALSE_REASSURANCE.test(lower)) problems.push('false_reassurance');

  if (context.severity === 'high' && /\b(mild|minor|low[- ]risk|slight)\b/i.test(text)) problems.push('severity_understated');
  if (context.severity !== 'high' && /\b(severe|life[- ]threatening|fatal|deadly|dangerous|emergency)\b/i.test(text)) {
    problems.push('severity_overstated');
  }

  if (!context.pair.every((salt) => lower.includes(firstWord(salt)))) problems.push('medicine_not_named');
  const allowed = new Set(context.pair.map(firstWord));
  const foreign = context.allSaltNames.map(firstWord).filter((w) => w.length > 4 && !allowed.has(w) && !['oral', 'cough'].includes(w));
  if (foreign.some((w) => new RegExp(`\\b${w}\\b`, 'i').test(text))) problems.push('unrelated_medicine');
  return problems;
}

import type { Instruction, MedicineForm, PrescriptionItem } from '../schemas/structured';

const FORM_PREFIX = /^(tablets?|tabs?|capsules?|caps?|syrup|syr|syp|injection|inj|drops?|ointment|oint|cream|gel|inhaler|sachet)\b\.?\s*/i;
const FORM_BY_PREFIX: Record<string, MedicineForm> = {
  tab: 'tablet', tabs: 'tablet', tablet: 'tablet', tablets: 'tablet',
  cap: 'capsule', caps: 'capsule', capsule: 'capsule', capsules: 'capsule',
  syp: 'syrup', syr: 'syrup', syrup: 'syrup',
  inj: 'injection', injection: 'injection',
  drop: 'drops', drops: 'drops',
  oint: 'ointment', ointment: 'ointment',
  cream: 'cream', gel: 'gel', inhaler: 'inhaler', sachet: 'sachet'
};

// One dose slot: 0, 1, 2, 0.5, ½ or 1/2. Lookarounds instead of \b because ½ is not a word character.
const SLOT = String.raw`(\d(?:\.\d)?|½|1\/2)`;
const DOSE_PATTERN = new RegExp(String.raw`(?<![\w./])${SLOT}\s*-\s*${SLOT}\s*-\s*${SLOT}(?![\w./])`);

const TIMES_PER_DAY: [RegExp, number][] = [
  [/\b(od|qd|once daily|once a day)\b/i, 1],
  [/\b(bd|bid|twice daily|twice a day)\b/i, 2],
  [/\b(tds|tid|thrice daily|three times a day)\b/i, 3],
  [/\b(qid|qds|four times a day)\b/i, 4]
];
const N_TIMES = /\b([1-6])\s*times?\s*(?:a|per)\s*day\b/i;
const BEDTIME = /\b(hs|at bedtime)\b/i;
const AS_NEEDED = /\b(sos|prn|as needed|when required|if needed)\b/i;
const DURATION = /(?:(?:\bx|×|\bfor)\s*(\d{1,3})\s*(days?|d|weeks?|wks?|w|months?)\b)|(?:\b(\d{1,3})\s*(days?|weeks?|wks?|months?)\b)/i;
const INSTRUCTION_PATTERNS: [RegExp, Instruction][] = [
  [/\b(after (?:food|meals?|breakfast|lunch|dinner))\b|\bp\.c\./i, 'after_food'],
  [/\b(before (?:food|meals?|breakfast|lunch|dinner))\b|\ba\.c\./i, 'before_food'],
  [/\bempty stomach\b/i, 'empty_stomach']
];
const STRENGTH = /(\d+(?:\.\d+)?)\s*(mg|mcg|gm|g|ml|iu|%)(?![a-z])/i;

const slotValue = (slot: string) => (slot === '½' || slot === '1/2' ? 0.5 : Number(slot));

function durationInDays(amount: number, unit: string): number {
  const u = unit.toLowerCase();
  if (u.startsWith('w')) return amount * 7;
  if (u.startsWith('m')) return amount * 30;
  return amount;
}

function firstIndex(text: string, patterns: RegExp[]): number {
  return Math.min(...patterns.map((p) => text.search(p)).filter((i) => i >= 0), text.length);
}

export function parseLine(rawLine: string, lineNo: number): PrescriptionItem | null {
  let text = rawLine.trim().replace(/^(rx|℞)[:.\s]+/i, '').replace(/^(\d{1,2}[.)]|[-•*])\s+/, '');

  const formMatch = text.match(FORM_PREFIX);
  const form = formMatch ? FORM_BY_PREFIX[formMatch[1].toLowerCase()] : undefined;
  if (formMatch) text = text.slice(formMatch[0].length);

  const doseMatch = text.match(DOSE_PATTERN);
  const dose = doseMatch
    ? { morning: slotValue(doseMatch[1]), afternoon: slotValue(doseMatch[2]), night: slotValue(doseMatch[3]) }
    : undefined;

  const abbreviation = TIMES_PER_DAY.find(([pattern]) => pattern.test(text));
  const nTimes = text.match(N_TIMES);
  const bedtime = BEDTIME.test(text);
  const asNeeded = AS_NEEDED.test(text);

  let timesPerDay: number | undefined;
  if (dose) timesPerDay = [dose.morning, dose.afternoon, dose.night].filter((d) => d > 0).length || undefined;
  else if (abbreviation) timesPerDay = abbreviation[1];
  else if (nTimes) timesPerDay = Number(nTimes[1]);
  else if (bedtime) timesPerDay = 1;

  const durationMatch = text.match(DURATION);
  const durationDays = durationMatch
    ? durationInDays(Number(durationMatch[1] ?? durationMatch[3]), durationMatch[2] ?? durationMatch[4])
    : undefined;

  const instructions = INSTRUCTION_PATTERNS.find(([pattern]) => pattern.test(text))?.[1] ?? (bedtime ? 'at_bedtime' : undefined);

  const strengthMatch = text.match(STRENGTH);
  const strength = strengthMatch ? `${strengthMatch[1]} ${strengthMatch[2].toLowerCase().replace('gm', 'g')}` : undefined;

  const signalPatterns = [DOSE_PATTERN, N_TIMES, BEDTIME, AS_NEEDED, DURATION, ...TIMES_PER_DAY.map(([p]) => p), ...INSTRUCTION_PATTERNS.map(([p]) => p)];
  const drugName = text.slice(0, firstIndex(text, signalPatterns)).replace(/[\s\-–:,;.]+$/, '').trim();

  const hasFrequency = Boolean(dose || timesPerDay || asNeeded);
  const looksLikeMedicine = Boolean(form) || (Boolean(strength) && (hasFrequency || durationDays !== undefined)) || (hasFrequency && durationDays !== undefined);
  if (!looksLikeMedicine || drugName.length < 2 || !/[a-z]/i.test(drugName)) return null;

  const frequencyText =
    doseMatch?.[0] ??
    (abbreviation ? text.match(abbreviation[0])?.[0] : undefined) ??
    nTimes?.[0] ??
    text.match(BEDTIME)?.[0] ??
    text.match(AS_NEEDED)?.[0];
  const confidence = Math.min(1, 0.4 + (form ? 0.2 : 0) + (hasFrequency ? 0.2 : 0) + (durationDays ? 0.1 : 0) + (strength ? 0.1 : 0));

  return {
    lineNo,
    rawLine: rawLine.trim(),
    drugName,
    form,
    strength,
    dose,
    timesPerDay,
    asNeeded,
    frequencyText,
    durationDays,
    instructions,
    confidence: Math.round(confidence * 100) / 100
  };
}

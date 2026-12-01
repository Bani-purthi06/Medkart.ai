import conditions from '../../../../data/seeds/conditions-otc/conditions.json';
import { normaliseText } from '../critical-symptoms/red-flags';

export type Condition = (typeof conditions)[number];

export const CONDITIONS: Condition[] = conditions;

export function matchConditions(text: string): Condition[] {
  const normalised = normaliseText(text);
  return conditions.filter((c) => c.patterns.some((p) => new RegExp(p, 'i').test(normalised)));
}

export interface OtcCandidate {
  id: number;
  medicineName: string;
  isRxOnly: boolean;
  salts: { saltName: string }[];
}

// Only medicines explicitly marked non-prescription, whose every ingredient is on the condition's list.
export function otcOptionsFor<T extends OtcCandidate>(condition: Condition, medicines: T[]): T[] {
  const allowed = new Set(condition.otcSalts.map((s) => s.toLowerCase()));
  return medicines.filter(
    (m) => m.isRxOnly === false && m.salts.length > 0 && m.salts.every((s) => allowed.has(s.saltName.toLowerCase()))
  );
}

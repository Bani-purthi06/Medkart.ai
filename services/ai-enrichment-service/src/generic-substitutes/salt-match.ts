import { normalizeForm, normalizeStrength } from '../anomaly/nppa-reference/units';

export interface SubstituteInput {
  id: number;
  medicineName: string;
  strength: string | null;
  dosageForm: string | null;
  salts: { id: number }[];
}

// Release type changes how a medicine acts, so SR/XR/DR etc. must match exactly.
export function releaseType(name: string): string {
  return (name.match(/\b(sr|xr|er|cr|dr|mr|la|xl|pr)\b/i)?.[1] ?? '').toLowerCase();
}

// A substitute must have exactly the same salts, strength, form and release type. Nothing "close" counts.
export function isTrueSubstitute(reference: SubstituteInput, candidate: SubstituteInput): boolean {
  if (reference.id === candidate.id || reference.salts.length === 0) return false;
  const key = (m: SubstituteInput) => m.salts.map((s) => s.id).sort((a, b) => a - b).join(',');
  return (
    key(reference) === key(candidate) &&
    normalizeStrength(reference.strength) !== '' &&
    normalizeStrength(reference.strength) === normalizeStrength(candidate.strength) &&
    normalizeForm(reference.dosageForm) === normalizeForm(candidate.dosageForm) &&
    releaseType(reference.medicineName) === releaseType(candidate.medicineName)
  );
}

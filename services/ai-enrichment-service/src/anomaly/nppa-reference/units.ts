const COUNTABLE = /(\d+)\s*(tablets?|tabs?|capsules?|caps?|sachets?|lozenges?|'s\b|s\b)/i;
const STRIP = /strip\s+of\s+(\d+)/i;

// Number of tablets/capsules in a pack, or null when it cannot be told (e.g. "100 ml").
export function unitsInPack(packSize: string | null | undefined): number | null {
  if (!packSize) return null;
  const match = packSize.match(STRIP) ?? packSize.match(COUNTABLE);
  const units = match ? Number(match[1]) : NaN;
  return Number.isInteger(units) && units > 0 && units <= 1000 ? units : null;
}

export const normalizeStrength = (strength: string | null | undefined) => (strength ?? '').toLowerCase().replace(/\s+/g, '');
export const normalizeForm = (form: string | null | undefined) => (form ?? '').trim().toLowerCase().replace(/s$/, '');

export interface CeilingRow {
  saltId: number;
  strength: string;
  dosageForm: string;
  ceilingPerUnit: number;
  isSample: boolean;
  source: string;
}

// NPPA ceilings are per salt + strength + form; combination products are not matched.
export function findCeiling(
  medicine: { salts: { id: number }[]; strength: string | null; dosageForm: string | null },
  ceilings: CeilingRow[]
): CeilingRow | null {
  if (medicine.salts.length !== 1) return null;
  return (
    ceilings.find(
      (c) =>
        c.saltId === medicine.salts[0].id &&
        normalizeStrength(c.strength) === normalizeStrength(medicine.strength) &&
        normalizeForm(c.dosageForm) === normalizeForm(medicine.dosageForm)
    ) ?? null
  );
}

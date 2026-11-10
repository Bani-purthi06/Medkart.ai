import { getSaltsForMedicine } from '@medcompare/persistence-service';
import type { Salt } from '@medcompare/shared-types';

export function formatSalt(salt: Salt): string {
  return salt.saltStrength ? `${salt.saltName} ${salt.saltStrength}` : salt.saltName;
}

export async function saltsForMedicine(medicineId: number): Promise<Salt[]> {
  return getSaltsForMedicine(medicineId);
}

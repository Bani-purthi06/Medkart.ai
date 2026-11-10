import type { Medicine, RxStatus } from '@medcompare/shared-types';

// Anything not explicitly marked OTC is treated as prescription-only, the safe default.
export function rxStatusOf(medicine: Pick<Medicine, 'isRxOnly'>): RxStatus {
  return medicine.isRxOnly === false ? 'otc' : 'rx_required';
}

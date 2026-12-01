import { claimPriceDrops, type DueAlert } from '@medcompare/persistence-service';

import { deliver } from './deliver';

export const priceDropMessage = (alert: DueAlert) =>
  `${alert.medicineName} is now ₹${alert.price!.toFixed(2)}, at or below your target of ₹${alert.targetPrice!.toFixed(2)}.`;

export async function checkPriceAlerts(): Promise<number> {
  const due = await claimPriceDrops();
  for (const alert of due) await deliver(alert, 'price_drop', priceDropMessage(alert));
  return due.length;
}

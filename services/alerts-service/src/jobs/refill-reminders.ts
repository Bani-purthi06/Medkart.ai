import { claimDueRefills } from '@medcompare/persistence-service';

import { deliver } from './deliver';

export async function sendRefillReminders(): Promise<number> {
  const due = await claimDueRefills();
  for (const alert of due) {
    await deliver(alert, 'refill', `Time to refill ${alert.medicineName}. Check your prescription is still current.`);
  }
  return due.length;
}

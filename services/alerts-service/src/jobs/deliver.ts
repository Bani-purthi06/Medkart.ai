import { insertAlert, type DueAlert } from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

import { getChannel } from '../channels';

// The in-app alert is always stored; extra channels are best effort and recorded only when really sent.
export async function deliver(alert: DueAlert, type: 'price_drop' | 'refill', message: string): Promise<void> {
  const base = { userId: alert.userId, medicineId: alert.medicineId, type, price: alert.price, message };
  await insertAlert({ ...base, channel: 'in_app' });
  for (const name of alert.channels) {
    const channel = getChannel(name);
    if (!channel) continue;
    try {
      await channel.send({ userId: alert.userId, message });
      if (channel.configured) await insertAlert({ ...base, channel: name });
    } catch (error) {
      logger.warn('notification failed', { channel: name, error: error instanceof Error ? error.message : String(error) });
    }
  }
}

import { logger } from '@medcompare/shared-utils';

import { checkPriceAlerts } from './jobs/check-alerts';
import { sendRefillReminders } from './jobs/refill-reminders';

export async function runAlertJobs(): Promise<{ priceDrops: number; refills: number }> {
  return { priceDrops: await checkPriceAlerts(), refills: await sendRefillReminders() };
}

// Runs once at start and then on a timer; a slow run is never overlapped by the next one.
export function startAlertScheduler(intervalMs: number, job: () => Promise<unknown> = runAlertJobs): () => void {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await job();
    } catch (error) {
      logger.error('alert job failed', { error: error instanceof Error ? error.message : String(error) });
    } finally {
      running = false;
    }
  };
  void tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

export { checkPriceAlerts } from './jobs/check-alerts';
export { sendRefillReminders } from './jobs/refill-reminders';
export { registerChannel, getChannel, type Channel } from './channels';

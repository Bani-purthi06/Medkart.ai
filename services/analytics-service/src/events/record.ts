import { insertEvent } from '@medcompare/persistence-service';
import { logger } from '@medcompare/shared-utils';

type Event = Parameters<typeof insertEvent>[0];

// Analytics must never break or slow the request that caused it.
export function track(event: Event): void {
  insertEvent(event).catch((error) => logger.warn('analytics event dropped', { type: event.type, error: String(error) }));
}

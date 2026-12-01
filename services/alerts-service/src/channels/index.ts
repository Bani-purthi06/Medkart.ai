import { logger } from '@medcompare/shared-utils';

export interface Notification {
  userId: number;
  message: string;
}

export interface Channel {
  readonly name: 'email' | 'sms' | 'push';
  readonly configured: boolean;
  send(notification: Notification): Promise<void>;
}

// Providers are an open decision (docs/research/notification-service-options.md). Until one is plugged in,
// alerts are delivered in-app only and other channels are logged, never silently reported as sent.
function unconfigured(name: Channel['name']): Channel {
  return {
    name,
    configured: false,
    async send({ userId }) {
      logger.info('notification channel not configured', { channel: name, userId });
    }
  };
}

const channels = new Map<string, Channel>((['email', 'sms', 'push'] as const).map((n) => [n, unconfigured(n)]));

export function registerChannel(channel: Channel): void {
  channels.set(channel.name, channel);
}

export function getChannel(name: string): Channel | undefined {
  return channels.get(name);
}

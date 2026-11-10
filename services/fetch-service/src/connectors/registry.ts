import { listPlatforms } from '@medcompare/persistence-service';

import { apollo247Connector } from './apollo247/apollo247.scraper';
import { netmedsConnector } from './netmeds/netmeds.scraper';
import { onemgConnector } from './onemg/onemg.scraper';
import { pharmeasyConnector } from './pharmeasy/pharmeasy.scraper';
import { truemedsConnector } from './truemeds/truemeds.scraper';
import type { Connector } from './types';

const connectors = new Map<string, Connector>();

export function registerConnector(connector: Connector): void {
  connectors.set(connector.slug, connector);
}

export function getConnector(slug: string): Connector | undefined {
  return connectors.get(slug);
}

[onemgConnector, pharmeasyConnector, netmedsConnector, truemedsConnector, apollo247Connector].forEach(registerConnector);

export interface EnabledPlatform {
  platformId: number;
  connector: Connector;
}

// A platform is fetched only if it has a connector AND is switched on in the platforms table.
// Admins flip platforms.is_active at runtime; no restart needed.
export async function listEnabledConnectors(): Promise<EnabledPlatform[]> {
  const platforms = await listPlatforms();
  return platforms.flatMap((platform) => {
    const connector = connectors.get(platform.platformSlug);
    return platform.isActive !== false && connector ? [{ platformId: platform.id, connector }] : [];
  });
}

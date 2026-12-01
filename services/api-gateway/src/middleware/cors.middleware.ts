import cors from 'cors';

import { loadEnv } from '@medcompare/shared-config';

// CORS_ORIGIN may list several addresses separated by commas.
export function allowedOrigins(): string[] {
  return loadEnv()
    .corsOrigin.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function corsMiddleware() {
  return cors({ origin: allowedOrigins(), credentials: true });
}

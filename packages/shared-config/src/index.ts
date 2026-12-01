export interface AppConfig {
  nodeEnv: string;
  port: number;
  gatewayPort: number;
  databaseUrl: string;
  redisUrl: string;
  corsOrigin: string;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
}

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret.length < 32 || secret.startsWith('change-me')) {
      throw new Error('JWT_SECRET must be set to a random value of at least 32 characters in production');
    }
    return secret;
  }
  return secret || 'dev-only-insecure-secret-change-me';
}

export function loadEnv(): AppConfig {
  return {
    nodeEnv: process.env.NODE_ENV ?? 'development',
    port: Number(process.env.PORT ?? 4000),
    gatewayPort: Number(process.env.GATEWAY_PORT ?? 4100),
    databaseUrl: process.env.DATABASE_URL ?? 'postgresql://medcompare:medcompare@localhost:5432/medcompare',
    redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
    corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    jwtSecret: resolveJwtSecret(),
    accessTokenTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 15 * 60),
    refreshTokenTtlSeconds: Number(process.env.REFRESH_TOKEN_TTL_SECONDS ?? 7 * 24 * 60 * 60)
  };
}

export const DEFAULT_CACHE_TTL_SECONDS = 5 * 60 * 60;

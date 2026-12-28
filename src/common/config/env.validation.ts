export interface ValidatedEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  CORS_ORIGIN: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_EXPIRES_IN: string;
  JWT_REFRESH_EXPIRES_IN: string;
  COOKIE_SECURE: boolean;
}

export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const nodeEnv = String(config.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error(`Invalid NODE_ENV: ${nodeEnv}`);
  }

  const port = Number(config.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT: ${String(config.PORT)}`);
  }

  const databaseUrl = String(config.DATABASE_URL ?? '').trim();
  if (!databaseUrl) {
    throw new Error('Missing required environment variable: DATABASE_URL');
  }

  const jwtAccessSecret = String(config.JWT_ACCESS_SECRET ?? '').trim();
  const jwtRefreshSecret = String(config.JWT_REFRESH_SECRET ?? '').trim();
  const minSecretLen = nodeEnv === 'production' ? 32 : 16;

  if (jwtAccessSecret.length < minSecretLen) {
    throw new Error(
      `JWT_ACCESS_SECRET must be at least ${minSecretLen} characters long`,
    );
  }
  if (jwtRefreshSecret.length < minSecretLen) {
    throw new Error(
      `JWT_REFRESH_SECRET must be at least ${minSecretLen} characters long`,
    );
  }
  if (jwtAccessSecret === jwtRefreshSecret) {
    throw new Error('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }

  const corsOrigin = String(
    config.CORS_ORIGIN ?? 'http://localhost:3000',
  ).trim();
  const cookieSecureRaw = String(
    config.COOKIE_SECURE ?? (nodeEnv === 'production' ? 'true' : 'false'),
  ).toLowerCase();

  return {
    NODE_ENV: nodeEnv as ValidatedEnv['NODE_ENV'],
    PORT: port,
    DATABASE_URL: databaseUrl,
    CORS_ORIGIN: corsOrigin,
    JWT_ACCESS_SECRET: jwtAccessSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    JWT_ACCESS_EXPIRES_IN: String(config.JWT_ACCESS_EXPIRES_IN ?? '15m'),
    JWT_REFRESH_EXPIRES_IN: String(config.JWT_REFRESH_EXPIRES_IN ?? '7d'),
    COOKIE_SECURE: cookieSecureRaw === 'true',
  };
}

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
  AZURE_SPEECH_KEY: string;
  AZURE_SPEECH_REGION: string;
  AZURE_SPEECH_ENDPOINT: string;
  AZURE_SPEECH_TIMEOUT_MS: number;
  PRONUNCIATION_PROBLEM_THRESHOLD: number;
  GEMINI_API_KEY: string;
  GEMINI_MODEL: string;
  GEMINI_LIVE_MODEL: string;
  GEMINI_ENDPOINT: string;
  GEMINI_TIMEOUT_MS: number;
  GEMINI_LIVE_TIMEOUT_MS: number;
  DAILY_PRONUNCIATION_LIMIT: number;
  DAILY_GEMINI_EXPLANATION_LIMIT: number;
  MAX_AUDIO_UPLOAD_BYTES: number;
  MAX_AUDIO_DURATION_SECONDS: number;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_USER: string;
  SMTP_PASS: string;
  SMTP_FROM: string;
}

function parsePositiveInt(
  raw: unknown,
  defaultValue: number,
  name: string,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return defaultValue;
  }
  const num = Number(raw);
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new Error(`Invalid ${name}: ${String(raw)}`);
  }
  return num;
}

export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const nodeEnv = String(config.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error(`Invalid NODE_ENV: ${nodeEnv}`);
  }

  const port = parsePositiveInt(config.PORT, 4000, 'PORT', 1, 65535);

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

  const azureTimeoutMs = parsePositiveInt(
    config.AZURE_SPEECH_TIMEOUT_MS,
    8000,
    'AZURE_SPEECH_TIMEOUT_MS',
    1000,
    25000,
  );
  const geminiTimeoutMs = parsePositiveInt(
    config.GEMINI_TIMEOUT_MS,
    15000,
    'GEMINI_TIMEOUT_MS',
    1000,
    45000,
  );
  const geminiLiveTimeoutMs = parsePositiveInt(
    config.GEMINI_LIVE_TIMEOUT_MS,
    20000,
    'GEMINI_LIVE_TIMEOUT_MS',
    1000,
    60000,
  );
  const dailyPronLimit = parsePositiveInt(
    config.DAILY_PRONUNCIATION_LIMIT,
    20,
    'DAILY_PRONUNCIATION_LIMIT',
    1,
    10000,
  );
  const dailyGeminiLimit = parsePositiveInt(
    config.DAILY_GEMINI_EXPLANATION_LIMIT,
    30,
    'DAILY_GEMINI_EXPLANATION_LIMIT',
    1,
    10000,
  );
  const maxAudioBytes = parsePositiveInt(
    config.MAX_AUDIO_UPLOAD_BYTES,
    10 * 1024 * 1024,
    'MAX_AUDIO_UPLOAD_BYTES',
    100 * 1024,
    25 * 1024 * 1024,
  );
  const maxAudioDuration = parsePositiveInt(
    config.MAX_AUDIO_DURATION_SECONDS,
    30,
    'MAX_AUDIO_DURATION_SECONDS',
    3,
    60,
  );
  const problemThreshold = parsePositiveInt(
    config.PRONUNCIATION_PROBLEM_THRESHOLD,
    90,
    'PRONUNCIATION_PROBLEM_THRESHOLD',
    60,
    98,
  );
  const smtpPort = parsePositiveInt(
    config.SMTP_PORT,
    465,
    'SMTP_PORT',
    1,
    65535,
  );
  const smtpHost =
    String(config.SMTP_HOST ?? 'smtp.gmail.com').trim() || 'smtp.gmail.com';
  const smtpUser = String(config.SMTP_USER ?? '').trim();
  const rawSmtpPass = String(config.SMTP_PASS ?? '');
  const smtpPass = smtpHost.toLowerCase().includes('gmail.com')
    ? rawSmtpPass.replace(/\s+/g, '')
    : rawSmtpPass.trim();
  const smtpFrom = String(config.SMTP_FROM ?? '').trim();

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
    AZURE_SPEECH_KEY: String(config.AZURE_SPEECH_KEY ?? '').trim(),
    AZURE_SPEECH_REGION: String(config.AZURE_SPEECH_REGION ?? '').trim(),
    AZURE_SPEECH_ENDPOINT: String(config.AZURE_SPEECH_ENDPOINT ?? '').trim(),
    AZURE_SPEECH_TIMEOUT_MS: azureTimeoutMs,
    PRONUNCIATION_PROBLEM_THRESHOLD: problemThreshold,
    GEMINI_API_KEY: String(config.GEMINI_API_KEY ?? '').trim(),
    GEMINI_MODEL:
      String(config.GEMINI_MODEL ?? 'gemini-3.5-flash-lite').trim() ||
      'gemini-3.5-flash-lite',
    GEMINI_LIVE_MODEL:
      String(config.GEMINI_LIVE_MODEL ?? 'models/gemini-3.8-live').trim() ||
      'models/gemini-3.8-live',
    GEMINI_ENDPOINT: String(config.GEMINI_ENDPOINT ?? '').trim(),
    GEMINI_TIMEOUT_MS: geminiTimeoutMs,
    GEMINI_LIVE_TIMEOUT_MS: geminiLiveTimeoutMs,
    DAILY_PRONUNCIATION_LIMIT: dailyPronLimit,
    DAILY_GEMINI_EXPLANATION_LIMIT: dailyGeminiLimit,
    MAX_AUDIO_UPLOAD_BYTES: maxAudioBytes,
    MAX_AUDIO_DURATION_SECONDS: maxAudioDuration,
    SMTP_HOST: smtpHost,
    SMTP_PORT: smtpPort,
    SMTP_USER: smtpUser,
    SMTP_PASS: smtpPass,
    SMTP_FROM: smtpFrom,
  };
}

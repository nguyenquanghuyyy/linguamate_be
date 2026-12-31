import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const validConfig = {
    NODE_ENV: 'development',
    PORT: '4000',
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/linguamate',
    CORS_ORIGIN: 'http://localhost:3000',
    JWT_ACCESS_SECRET: 'access-secret-at-least-16-chars',
    JWT_REFRESH_SECRET: 'refresh-secret-at-least-16-chars',
    COOKIE_SECURE: 'false',
  };

  it('accepts valid configuration', () => {
    const parsed = validateEnv(validConfig);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.COOKIE_SECURE).toBe(false);
  });

  it('rejects missing DATABASE_URL', () => {
    expect(() => validateEnv({ ...validConfig, DATABASE_URL: '' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects identical access and refresh secrets', () => {
    expect(() =>
      validateEnv({
        ...validConfig,
        JWT_REFRESH_SECRET: validConfig.JWT_ACCESS_SECRET,
      }),
    ).toThrow(/must be different/);
  });

  it('enforces >= 32 character secrets in production', () => {
    expect(() =>
      validateEnv({
        ...validConfig,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'short-secret-12345',
      }),
    ).toThrow(/at least 32/);
  });

  it('normalizes Gmail App Password spaces automatically for smtp.gmail.com', () => {
    const parsed = validateEnv({
      ...validConfig,
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '465',
      SMTP_USER: 'linguamate@gmail.com',
      SMTP_PASS: 'abcd efgh ijkl mnop',
    });
    expect(parsed.SMTP_PASS).toBe('abcdefghijklmnop');
    expect(parsed.SMTP_PORT).toBe(465);
  });
});

import type { NextFunction, Request, Response } from 'express';
import {
  createOriginCsrfGuardMiddleware,
  isOriginAllowedForRequest,
  redactSensitiveText,
} from './security.util';

describe('security.util', () => {
  const allowedOrigins = [
    'http://localhost:3000',
    'https://linguamate.vercel.app/',
  ];

  describe('isOriginAllowedForRequest & createOriginCsrfGuardMiddleware', () => {
    it('always allows safe read-only methods (GET, HEAD, OPTIONS)', () => {
      expect(
        isOriginAllowedForRequest({
          method: 'GET',
          originHeader: 'https://evil.example',
          secFetchSiteHeader: 'cross-site',
          allowedOrigins,
        }),
      ).toBe(true);

      expect(
        isOriginAllowedForRequest({
          method: 'OPTIONS',
          originHeader: 'https://evil.example',
          allowedOrigins,
        }),
      ).toBe(true);
    });

    it('allows POST/PATCH/DELETE from whitelisted origins (case & trailing-slash normalized)', () => {
      expect(
        isOriginAllowedForRequest({
          method: 'POST',
          originHeader: 'http://localhost:3000',
          allowedOrigins,
        }),
      ).toBe(true);

      expect(
        isOriginAllowedForRequest({
          method: 'PATCH',
          originHeader: 'HTTPS://LINGUAMATE.VERCEL.APP',
          secFetchSiteHeader: 'cross-site',
          allowedOrigins,
        }),
      ).toBe(true);
    });

    it('blocks state-changing requests from untrusted Origin or sandboxed Origin: null', () => {
      expect(
        isOriginAllowedForRequest({
          method: 'POST',
          originHeader: 'https://evil.example',
          allowedOrigins,
        }),
      ).toBe(false);

      expect(
        isOriginAllowedForRequest({
          method: 'POST',
          originHeader: 'null',
          allowedOrigins,
        }),
      ).toBe(false);
    });

    it('blocks cross-site browser mutations that stripped Origin but carry Sec-Fetch-Site: cross-site', () => {
      expect(
        isOriginAllowedForRequest({
          method: 'POST',
          originHeader: undefined,
          secFetchSiteHeader: 'cross-site',
          allowedOrigins,
        }),
      ).toBe(false);
    });

    it('allows server-to-server / CLI / Supertest requests without Origin and without cross-site fetch metadata', () => {
      expect(
        isOriginAllowedForRequest({
          method: 'POST',
          originHeader: undefined,
          secFetchSiteHeader: undefined,
          allowedOrigins,
        }),
      ).toBe(true);
    });

    it('middleware responds 403 JSON and does not invoke next() on disallowed cross-origin POST', () => {
      const middleware = createOriginCsrfGuardMiddleware(allowedOrigins);
      const req = {
        method: 'POST',
        headers: { origin: 'https://attacker.site' },
        originalUrl: '/api/auth/refresh?token=mySecretToken',
        url: '/api/auth/refresh?token=mySecretToken',
      } as unknown as Request;

      const jsonMock = jest.fn();
      const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
      const res = { status: statusMock } as unknown as Response;
      const next: NextFunction = jest.fn();

      middleware(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(statusMock).toHaveBeenCalledWith(403);
      expect(jsonMock).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 403,
          path: '/api/auth/refresh?token=[REDACTED]',
        }),
      );
    });
  });

  describe('redactSensitiveText', () => {
    it('redacts PostgreSQL credentials, query keys/tokens, Bearer JWTs, and Azure header keys', () => {
      const raw =
        'Failed connecting to postgresql://neondb_owner:SuperSecretPass123@ep-cool.aws.neon.tech/linguamate?sslmode=require ' +
        'and wss://generativelanguage.googleapis.com/ws?key=AIzaSyDummyKey12345&alt=sse ' +
        'with Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.payload.sig ' +
        'and Ocp-Apim-Subscription-Key: 9f8e7d6c5b4a3210';

      const sanitized = redactSensitiveText(raw);

      expect(sanitized).not.toContain('SuperSecretPass123');
      expect(sanitized).not.toContain('AIzaSyDummyKey12345');
      expect(sanitized).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
      expect(sanitized).not.toContain('9f8e7d6c5b4a3210');
      expect(sanitized).toContain('postgresql://[REDACTED]@ep-cool.aws.neon.tech');
      expect(sanitized).toContain('?key=[REDACTED]&alt=sse');
      expect(sanitized).toContain('Bearer [REDACTED]');
      expect(sanitized).toContain('Ocp-Apim-Subscription-Key: [REDACTED]');
    });
  });
});

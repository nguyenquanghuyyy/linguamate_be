import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy (Instant Session Revocation via sid)', () => {
  let strategy: JwtStrategy;
  let prisma: {
    refreshSession: {
      findUnique: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      refreshSession: {
        findUnique: jest.fn(),
      },
    };
    const configService = {
      getOrThrow: jest.fn().mockReturnValue('test-access-secret-1234567890'),
    } as unknown as ConfigService;

    strategy = new JwtStrategy(
      configService,
      prisma as unknown as PrismaService,
    );
  });

  it('rejects access token missing sid or with wrong token type', async () => {
    await expect(
      strategy.validate({
        sub: 'user-1',
        email: 'u@example.com',
        role: UserRole.LEARNER,
        type: 'access',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('immediately rejects access token when session is revoked (logout / changePassword / resetPassword)', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: 'admin-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        role: UserRole.ADMIN,
      },
    });

    await expect(
      strategy.validate({
        sub: 'admin-1',
        sid: 'sess-1',
        email: 'admin@example.com',
        role: UserRole.ADMIN,
        type: 'access',
      }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('returns live user role from DB when session is active', async () => {
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: 'sess-2',
      userId: 'admin-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 600_000),
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        role: UserRole.ADMIN,
      },
    });

    const user = await strategy.validate({
      sub: 'admin-1',
      sid: 'sess-2',
      email: 'admin@example.com',
      role: UserRole.LEARNER,
      type: 'access',
    });

    expect(user).toEqual({
      userId: 'admin-1',
      email: 'admin@example.com',
      role: UserRole.ADMIN,
    });
  });
});

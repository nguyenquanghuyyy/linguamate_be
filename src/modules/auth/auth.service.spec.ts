import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EnglishLevel, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    refreshSession: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const baseUser = {
    id: 'user-1',
    email: 'learner@example.com',
    fullName: 'Nguyen Van A',
    role: UserRole.LEARNER,
    englishLevel: EnglishLevel.BEGINNER,
    learningGoal: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      refreshSession: {
        create: jest.fn().mockResolvedValue({ id: 'sess-1' }),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };

    jwtService = new JwtService({});
    const configService = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'JWT_ACCESS_SECRET') return 'test-access-secret-1234567890';
        if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret-0987654321';
        throw new Error(`Unexpected key: ${key}`);
      }),
      get: jest.fn((key: string, defaultValue: string) => {
        if (key === 'JWT_ACCESS_EXPIRES_IN') return '15m';
        if (key === 'JWT_REFRESH_EXPIRES_IN') return '7d';
        return defaultValue;
      }),
    } as unknown as ConfigService;

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      configService,
    );
  });

  it('registers a new user with Argon2id password hash and creates a refresh session', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue(baseUser);

    const result = await service.register(
      {
        email: '  Learner@Example.com ',
        password: 'Password123',
        fullName: 'Nguyen Van A',
      },
      { userAgent: 'Jest', ipAddress: '127.0.0.1' },
    );

    expect(result.user.email).toBe('learner@example.com');
    expect(result.accessToken).toBeTruthy();
    expect(result.refreshToken).toBeTruthy();

    const createCall = prisma.user.create.mock.calls[0][0];
    expect(createCall.data.email).toBe('learner@example.com');
    expect(createCall.data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(createCall.data.passwordHash).not.toBe('Password123');
    expect(
      await argon2.verify(createCall.data.passwordHash, 'Password123'),
    ).toBe(true);
    expect(prisma.refreshSession.create).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate email registration with ConflictException', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing-user' });

    await expect(
      service.register(
        { email: 'learner@example.com', password: 'Password123' },
        {},
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects login with generic UnauthorizedException when password is wrong', async () => {
    const hash = await argon2.hash('CorrectPass1', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      passwordHash: hash,
    });

    await expect(
      service.login(
        { email: 'learner@example.com', password: 'WrongPassword1' },
        {},
      ),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('logs in successfully when credentials match', async () => {
    const hash = await argon2.hash('CorrectPass1', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      ...baseUser,
      passwordHash: hash,
    });

    const result = await service.login(
      { email: 'learner@example.com', password: 'CorrectPass1' },
      {},
    );

    expect(result.user.id).toBe(baseUser.id);
    expect('passwordHash' in result.user).toBe(false);
    expect(prisma.refreshSession.create).toHaveBeenCalledTimes(1);
  });

  it('rejects revoked refresh token on refresh', async () => {
    const refreshToken = await jwtService.signAsync(
      { sub: baseUser.id, jti: 'jti-1', type: 'refresh' },
      { secret: 'test-refresh-secret-0987654321', expiresIn: 3600 },
    );
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: baseUser.id,
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 3600_000),
      user: baseUser,
    });

    await expect(service.refresh(refreshToken, {})).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects concurrent duplicate refresh token rotation atomically', async () => {
    const refreshToken = await jwtService.signAsync(
      { sub: baseUser.id, jti: 'jti-2', type: 'refresh' },
      { secret: 'test-refresh-secret-0987654321', expiresIn: 3600 },
    );
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: 'sess-2',
      userId: baseUser.id,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 3600_000),
      user: baseUser,
    });
    prisma.refreshSession.updateMany.mockResolvedValue({ count: 0 });

    await expect(service.refresh(refreshToken, {})).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('changes password, hashes with Argon2id, and revokes all active sessions', async () => {
    const oldHash = await argon2.hash('OldPass123', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: baseUser.id,
      passwordHash: oldHash,
    });
    prisma.user.update.mockResolvedValue(baseUser);
    prisma.refreshSession.updateMany.mockResolvedValue({ count: 2 });

    await service.changePassword(baseUser.id, {
      currentPassword: 'OldPass123',
      newPassword: 'NewPass456',
    });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const updateCall = prisma.user.update.mock.calls[0][0];
    expect(updateCall.data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(
      await argon2.verify(updateCall.data.passwordHash, 'NewPass456'),
    ).toBe(true);
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: baseUser.id, revokedAt: null },
      }),
    );
  });

  it('rejects changePassword if current password is incorrect', async () => {
    const oldHash = await argon2.hash('OldPass123', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: baseUser.id,
      passwordHash: oldHash,
    });

    await expect(
      service.changePassword(baseUser.id, {
        currentPassword: 'WrongOldPass1',
        newPassword: 'NewPass456',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

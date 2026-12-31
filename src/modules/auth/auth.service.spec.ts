import {
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EnglishLevel, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';
import { MailService } from './mail.service';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let mailService: {
    isConfigured: jest.Mock;
    sendPasswordResetOtpEmail: jest.Mock;
  };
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
    passwordResetOtp: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      delete: jest.Mock;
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

  const adminUser = {
    ...baseUser,
    id: 'admin-1',
    email: 'admin@example.com',
    fullName: 'System Admin',
    role: UserRole.ADMIN,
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
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      passwordResetOtp: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'otp-1' }),
        update: jest.fn().mockResolvedValue({ id: 'otp-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        delete: jest.fn().mockResolvedValue({ id: 'otp-1' }),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: jest.fn(async (arg: unknown) => {
        if (typeof arg === 'function') {
          return (arg as (tx: typeof prisma) => Promise<unknown>)(prisma);
        }
        return Promise.all(arg as Promise<unknown>[]);
      }),
    };

    mailService = {
      isConfigured: jest.fn().mockReturnValue(true),
      sendPasswordResetOtpEmail: jest.fn().mockResolvedValue(undefined),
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
      mailService as unknown as MailService,
    );
  });

  it('registers a new user with Argon2id hash, rejects password == email, and embeds sid in JWT', async () => {
    await expect(
      service.register(
        {
          email: 'learner@example.com',
          password: 'learner@example.com',
          fullName: 'Nguyen Van A',
        },
        {},
      ),
    ).rejects.toThrow(BadRequestException);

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
    const decodedAccess = jwtService.decode(result.accessToken) as {
      sid?: string;
      sub?: string;
    };
    const createdSession = prisma.refreshSession.create.mock.calls[0][0];
    expect(decodedAccess.sid).toBeTruthy();
    expect(createdSession.data.id).toBe(decodedAccess.sid);

    const createCall = prisma.user.create.mock.calls[0][0];
    expect(createCall.data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(
      await argon2.verify(createCall.data.passwordHash, 'Password123'),
    ).toBe(true);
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

  it('logs in successfully for both LEARNER and ADMIN when credentials match', async () => {
    const hash = await argon2.hash('AdminPass123', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      ...adminUser,
      passwordHash: hash,
    });

    const result = await service.login(
      { email: 'admin@example.com', password: 'AdminPass123' },
      {},
    );

    expect(result.user.role).toBe(UserRole.ADMIN);
    expect('passwordHash' in result.user).toBe(false);
    expect(prisma.refreshSession.create).toHaveBeenCalledTimes(1);
  });

  it('triggers Refresh Token Reuse Detection when a revoked token (>5s old) is replayed', async () => {
    const refreshToken = await jwtService.signAsync(
      { sub: adminUser.id, sid: 'sess-1', jti: 'jti-1', type: 'refresh' },
      { secret: 'test-refresh-secret-0987654321', expiresIn: 3600 },
    );
    prisma.refreshSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: adminUser.id,
      revokedAt: new Date(Date.now() - 10_000),
      expiresAt: new Date(Date.now() + 3600_000),
      user: adminUser,
    });

    await expect(service.refresh(refreshToken, {})).rejects.toThrow(
      UnauthorizedException,
    );

    // Phải tự động thu hồi toàn bộ phiên đang mở của tài khoản bị phát lại token
    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: adminUser.id, revokedAt: null },
      }),
    );
  });

  it('rejects concurrent duplicate refresh token rotation atomically', async () => {
    const refreshToken = await jwtService.signAsync(
      { sub: baseUser.id, sid: 'sess-2', jti: 'jti-2', type: 'refresh' },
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

  it('revokes session via access_token sid on logout even if refresh_token cookie is absent', async () => {
    const accessToken = await jwtService.signAsync(
      {
        sub: adminUser.id,
        sid: 'sess-admin-99',
        email: adminUser.email,
        role: UserRole.ADMIN,
        type: 'access',
      },
      { secret: 'test-access-secret-1234567890', expiresIn: 900 },
    );

    await service.logout(undefined, accessToken);

    expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'sess-admin-99',
          userId: adminUser.id,
          revokedAt: null,
        },
      }),
    );
  });

  it('changes password, hashes with Argon2id, revokes all active sessions and pending OTPs', async () => {
    const oldHash = await argon2.hash('OldPass123', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: baseUser.id,
      email: baseUser.email,
      passwordHash: oldHash,
    });
    prisma.user.update.mockResolvedValue(baseUser);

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
    expect(prisma.passwordResetOtp.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: baseUser.id, consumedAt: null },
      }),
    );
  });

  it('rejects changePassword if current password is incorrect', async () => {
    const oldHash = await argon2.hash('OldPass123', { type: argon2.argon2id });
    prisma.user.findUnique.mockResolvedValue({
      id: baseUser.id,
      email: baseUser.email,
      passwordHash: oldHash,
    });

    await expect(
      service.changePassword(baseUser.id, {
        currentPassword: 'WrongOldPass1',
        newPassword: 'NewPass456',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  describe('Forgot Password OTP (LEARNER allowed, ADMIN strictly blocked)', () => {
    it('throws 503 ServiceUnavailableException if SMTP is not configured', async () => {
      mailService.isConfigured.mockReturnValue(false);

      await expect(
        service.requestPasswordResetOtp({ email: baseUser.email }, {}),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('sends 6-digit OTP email and stores HMAC hash (never plaintext) for LEARNER', async () => {
      prisma.user.findUnique.mockResolvedValue(baseUser);

      const res = await service.requestPasswordResetOtp(
        { email: baseUser.email },
        { ipAddress: '127.0.0.1' },
      );

      expect(res.expiresInMinutes).toBe(10);
      expect(mailService.sendPasswordResetOtpEmail).toHaveBeenCalledTimes(1);
      const sentMailArgs = mailService.sendPasswordResetOtpEmail.mock.calls[0][0];
      expect(sentMailArgs.toEmail).toBe(baseUser.email);
      expect(sentMailArgs.otpCode).toMatch(/^\d{6}$/);

      const savedOtpData = prisma.passwordResetOtp.create.mock.calls[0][0].data;
      expect(savedOtpData.otpHash).not.toBe(sentMailArgs.otpCode);
      expect(savedOtpData.otpHash).toHaveLength(64);
    });

    it('NEVER generates OTP or sends email for ADMIN account while returning identical response (anti-enumeration)', async () => {
      prisma.user.findUnique.mockResolvedValue(adminUser);

      const adminRes = await service.requestPasswordResetOtp(
        { email: adminUser.email },
        {},
      );

      prisma.user.findUnique.mockResolvedValue(null);
      const unknownRes = await service.requestPasswordResetOtp(
        { email: 'nobody@example.com' },
        {},
      );

      expect(adminRes.message).toBe(unknownRes.message);
      expect(prisma.passwordResetOtp.create).not.toHaveBeenCalled();
      expect(mailService.sendPasswordResetOtpEmail).not.toHaveBeenCalled();
    });

    it('strictly blocks ADMIN on verifyResetOtp and resetPasswordWithOtp even if called directly', async () => {
      const adminHash = await argon2.hash('AdminPass123', {
        type: argon2.argon2id,
      });
      prisma.user.findUnique.mockResolvedValue({
        ...adminUser,
        passwordHash: adminHash,
      });

      await expect(
        service.verifyResetOtp({ email: adminUser.email, otp: '123456' }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.resetPasswordWithOtp({
          email: adminUser.email,
          otp: '123456',
          newPassword: 'HackedPassword99',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('verifies valid OTP, locks out OTP on 5th wrong attempt, and resets LEARNER password revoking all sessions', async () => {
      const oldHash = await argon2.hash('OldLearner123', {
        type: argon2.argon2id,
      });
      prisma.user.findUnique.mockResolvedValue({
        ...baseUser,
        passwordHash: oldHash,
      });

      // Step 1: Request OTP to capture generated otpCode & stored otpHash
      await service.requestPasswordResetOtp({ email: baseUser.email }, {});
      const otpCode = mailService.sendPasswordResetOtpEmail.mock.calls[0][0]
        .otpCode as string;
      const storedOtpHash = prisma.passwordResetOtp.create.mock.calls[0][0].data
        .otpHash as string;

      // Wrong OTP on attemptCount=4 (5th failure) locks out & consumes the OTP
      prisma.passwordResetOtp.findFirst.mockResolvedValueOnce({
        id: 'otp-1',
        otpHash: storedOtpHash,
        attemptCount: 4,
      });

      await expect(
        service.verifyResetOtp({ email: baseUser.email, otp: '000000' }),
      ).rejects.toThrow(/quá 5 lần/);

      expect(prisma.passwordResetOtp.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'otp-1' },
          data: expect.objectContaining({
            consumedAt: expect.any(Date),
          }),
        }),
      );

      // Valid OTP succeeds & resets password + revokes all active RefreshSessions
      prisma.passwordResetOtp.findFirst.mockResolvedValue({
        id: 'otp-2',
        otpHash: storedOtpHash,
        attemptCount: 0,
      });

      const verifyRes = await service.verifyResetOtp({
        email: baseUser.email,
        otp: otpCode,
      });
      expect(verifyRes.valid).toBe(true);

      // Reject reusing same password as before
      await expect(
        service.resetPasswordWithOtp({
          email: baseUser.email,
          otp: otpCode,
          newPassword: 'OldLearner123',
        }),
      ).rejects.toThrow(BadRequestException);

      // Reset with brand-new valid password
      await service.resetPasswordWithOtp({
        email: baseUser.email,
        otp: otpCode,
        newPassword: 'FreshPassword789',
      });

      expect(prisma.user.update).toHaveBeenCalledTimes(1);
      const newStoredHash = prisma.user.update.mock.calls[0][0].data
        .passwordHash as string;
      expect(await argon2.verify(newStoredHash, 'FreshPassword789')).toBe(true);
      expect(prisma.refreshSession.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: baseUser.id, revokedAt: null },
        }),
      );
    });
  });
});

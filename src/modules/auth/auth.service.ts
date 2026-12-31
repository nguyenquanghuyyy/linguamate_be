import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EnglishLevel, Prisma, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import {
  createHash,
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'crypto';
import { parseDurationToSeconds } from '../../common/utils/duration.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyResetOtpDto } from './dto/verify-reset-otp.dto';
import { MailService } from './mail.service';
import type { AccessTokenPayload } from './strategies/jwt.strategy';

export interface SafeUserResponse {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  englishLevel: EnglishLevel;
  learningGoal: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthTokenBundle {
  accessToken: string;
  refreshToken: string;
  accessExpiresInSeconds: number;
  refreshExpiresInSeconds: number;
  user: SafeUserResponse;
}

interface RefreshTokenPayload {
  sub: string;
  sid?: string;
  jti: string;
  type: 'refresh';
}

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface ForgotPasswordResponse {
  message: string;
  expiresInMinutes: number;
  cooldownSeconds: number;
}

const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
};

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  englishLevel: true,
  learningGoal: true,
  createdAt: true,
  updatedAt: true,
} as const;

const REVOKED_SESSION_RETENTION_MS = 24 * 60 * 60 * 1000;
const REFRESH_REUSE_GRACE_MS = 5000;

const OTP_EXPIRES_MINUTES = 10;
const OTP_EXPIRES_MS = OTP_EXPIRES_MINUTES * 60 * 1000;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_RESEND_COOLDOWN_MS = OTP_RESEND_COOLDOWN_SECONDS * 1000;
const MAX_OTP_ATTEMPTS = 5;

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'Nếu email thuộc tài khoản học viên trên hệ thống, mã xác thực OTP 6 chữ số đã được gửi tới hộp thư Gmail của bạn (hiệu lực 10 phút).';

const INVALID_OR_EXPIRED_OTP_MESSAGE =
  'Mã xác thực OTP không chính xác hoặc đã hết hạn.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresInSeconds: number;
  private readonly refreshExpiresInSeconds: number;
  private dummyPasswordHashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    configService: ConfigService,
    private readonly mailService: MailService,
  ) {
    this.accessSecret = configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    this.refreshSecret = configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    this.accessExpiresInSeconds = parseDurationToSeconds(
      configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m'),
      900,
    );
    this.refreshExpiresInSeconds = parseDurationToSeconds(
      configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d'),
      604800,
    );
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private hashOtp(userId: string, otpCode: string): string {
    return createHmac('sha256', this.refreshSecret)
      .update(`pwd-reset-otp:${userId}:${otpCode}`)
      .digest('hex');
  }

  private verifyOtpHashTimingSafe(
    storedHexHash: string,
    userId: string,
    candidateOtp: string,
  ): boolean {
    const candidateHex = this.hashOtp(userId, candidateOtp);
    const storedBuf = Buffer.from(storedHexHash, 'hex');
    const candidateBuf = Buffer.from(candidateHex, 'hex');
    if (storedBuf.length === 0 || storedBuf.length !== candidateBuf.length) {
      return false;
    }
    return timingSafeEqual(storedBuf, candidateBuf);
  }

  private assertPasswordNotEqualEmail(password: string, email: string): void {
    const normalizedEmail = this.normalizeEmail(email);
    const normalizedPwd = password.trim().toLowerCase();
    if (normalizedPwd === normalizedEmail) {
      throw new BadRequestException(
        'Mật khẩu không được trùng với địa chỉ email đăng nhập.',
      );
    }
  }

  /**
   * Hash giả dùng để luôn chạy argon2.verify khi email không tồn tại hoặc không thuộc quyền hợp lệ,
   * giúp thời gian phản hồi đồng đều và chống dò tài khoản qua timing.
   */
  private getDummyPasswordHash(): Promise<string> {
    if (!this.dummyPasswordHashPromise) {
      this.dummyPasswordHashPromise = argon2.hash(
        randomUUID(),
        ARGON2_OPTIONS,
      );
    }
    return this.dummyPasswordHashPromise;
  }

  private async issueTokensAndSession(
    user: SafeUserResponse,
    meta: SessionMeta,
  ): Promise<AuthTokenBundle> {
    const sessionId = randomUUID();

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        sid: sessionId,
        email: user.email,
        role: user.role,
        type: 'access' as const,
      },
      {
        secret: this.accessSecret,
        expiresIn: this.accessExpiresInSeconds,
      },
    );

    const refreshToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        sid: sessionId,
        jti: randomUUID(),
        type: 'refresh' as const,
      },
      {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiresInSeconds,
      },
    );

    const now = new Date();
    const expiresAt = new Date(now.getTime() + this.refreshExpiresInSeconds * 1000);

    // Dọn các phiên đã hết hạn hoặc đã thu hồi quá 24 giờ của user để bảng refresh_sessions không phình vô hạn
    await this.prisma.refreshSession.deleteMany({
      where: {
        userId: user.id,
        OR: [
          { expiresAt: { lt: now } },
          {
            revokedAt: {
              lt: new Date(now.getTime() - REVOKED_SESSION_RETENTION_MS),
            },
          },
        ],
      },
    });

    await this.prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        expiresAt,
      },
    });

    return {
      accessToken,
      refreshToken,
      accessExpiresInSeconds: this.accessExpiresInSeconds,
      refreshExpiresInSeconds: this.refreshExpiresInSeconds,
      user,
    };
  }

  async register(dto: RegisterDto, meta: SessionMeta): Promise<AuthTokenBundle> {
    const email = this.normalizeEmail(dto.email);
    const fullName = dto.fullName?.trim() || null;

    this.assertPasswordNotEqualEmail(dto.password, email);

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email này đã được sử dụng.');
    }

    const passwordHash = await argon2.hash(dto.password, ARGON2_OPTIONS);

    try {
      const user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          fullName,
          role: UserRole.LEARNER,
        },
        select: SAFE_USER_SELECT,
      });

      return this.issueTokensAndSession(user, meta);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Email này đã được sử dụng.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto, meta: SessionMeta): Promise<AuthTokenBundle> {
    const email = this.normalizeEmail(dto.email);

    const userRecord = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...SAFE_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!userRecord) {
      // Vẫn chạy argon2.verify với hash giả để không lộ email tồn tại hay không qua thời gian phản hồi
      await argon2
        .verify(await this.getDummyPasswordHash(), dto.password)
        .catch(() => false);
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    const isPasswordValid = await argon2.verify(
      userRecord.passwordHash,
      dto.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }

    const safeUser: SafeUserResponse = {
      id: userRecord.id,
      email: userRecord.email,
      fullName: userRecord.fullName,
      role: userRecord.role,
      englishLevel: userRecord.englishLevel,
      learningGoal: userRecord.learningGoal,
      createdAt: userRecord.createdAt,
      updatedAt: userRecord.updatedAt,
    };
    return this.issueTokensAndSession(safeUser, meta);
  }

  async refresh(
    refreshToken: string | undefined,
    meta: SessionMeta,
  ): Promise<AuthTokenBundle> {
    if (!refreshToken) {
      throw new UnauthorizedException('Không tìm thấy phiên làm mới.');
    }

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        refreshToken,
        { secret: this.refreshSecret },
      );
    } catch {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn hoặc không hợp lệ.');
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException('Phiên làm mới không hợp lệ.');
    }

    const tokenHash = this.hashToken(refreshToken);
    const session = await this.prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: SAFE_USER_SELECT,
        },
      },
    });

    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ.');
    }

    const now = new Date();

    // Refresh Token Reuse Detection:
    // Nếu một refresh_token đã bị thu hồi trước đó (> 5s để trừ sai số mạng song song) lại bị gửi lên lần nữa,
    // thu hồi toàn bộ phiên đang hoạt động của tài khoản đó (cả ADMIN và LEARNER) để chống đánh cắp token.
    if (session.revokedAt !== null) {
      if (now.getTime() - session.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
        this.logger.warn(
          `Refresh token reuse detected for userId=${session.userId}; revoking all active sessions.`,
        );
        await this.prisma.refreshSession.updateMany({
          where: {
            userId: session.userId,
            revokedAt: null,
          },
          data: { revokedAt: now },
        });
      }
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi hoặc hết hạn.');
    }

    if (session.expiresAt <= now) {
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi hoặc hết hạn.');
    }

    // Thu hồi token cũ một cách nguyên tử trước khi cấp cặp token mới (chống race condition xoay vòng 2 lần)
    const revoked = await this.prisma.refreshSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    if (revoked.count !== 1) {
      throw new UnauthorizedException('Phiên đăng nhập đã được làm mới hoặc thu hồi.');
    }

    return this.issueTokensAndSession(session.user, meta);
  }

  async logout(
    refreshToken: string | undefined,
    accessToken?: string,
  ): Promise<void> {
    const now = new Date();

    if (refreshToken) {
      const tokenHash = this.hashToken(refreshToken);
      await this.prisma.refreshSession.updateMany({
        where: {
          tokenHash,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });
    }

    if (accessToken) {
      try {
        const payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
          accessToken,
          {
            secret: this.accessSecret,
            ignoreExpiration: true,
          },
        );
        if (payload?.type === 'access' && payload.sid && payload.sub) {
          await this.prisma.refreshSession.updateMany({
            where: {
              id: payload.sid,
              userId: payload.sub,
              revokedAt: null,
            },
            data: {
              revokedAt: now,
            },
          });
        }
      } catch {
        // Bỏ qua nếu accessToken không hợp lệ
      }
    }
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Mật khẩu mới phải khác mật khẩu hiện tại.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, passwordHash: true },
    });

    if (!user) {
      throw new UnauthorizedException('Tài khoản không tồn tại.');
    }

    this.assertPasswordNotEqualEmail(dto.newPassword, user.email);

    const isCurrentValid = await argon2.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!isCurrentValid) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
    }

    const isSameAsStored = await argon2.verify(
      user.passwordHash,
      dto.newPassword,
    );
    if (isSameAsStored) {
      throw new BadRequestException(
        'Mật khẩu mới phải khác mật khẩu hiện tại.',
      );
    }

    const newPasswordHash = await argon2.hash(dto.newPassword, ARGON2_OPTIONS);
    const now = new Date();

    // Cập nhật mật khẩu, thu hồi toàn bộ phiên đăng nhập cũ và hủy mọi mã OTP đang chờ trong cùng 1 transaction
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash: newPasswordHash },
      }),
      this.prisma.refreshSession.updateMany({
        where: {
          userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      }),
      this.prisma.passwordResetOtp.updateMany({
        where: {
          userId,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      }),
    ]);
  }

  /**
   * Yêu cầu gửi mã OTP 6 chữ số về Gmail để khôi phục mật khẩu.
   * Chính sách bảo mật:
   * - CHỈ áp dụng cho tài khoản LEARNER.
   * - Tài khoản ADMIN hoàn toàn không được phép đặt lại mật khẩu qua luồng công khai trên web;
   *   hệ thống vẫn trả thông báo chung đồng nhất để không lộ danh tính email Admin.
   */
  async requestPasswordResetOtp(
    dto: ForgotPasswordDto,
    meta: SessionMeta,
  ): Promise<ForgotPasswordResponse> {
    if (!this.mailService.isConfigured()) {
      throw new ServiceUnavailableException(
        'Chức năng gửi email OTP khôi phục mật khẩu chưa được cấu hình trên máy chủ (thiếu SMTP_USER / SMTP_PASS).',
      );
    }

    const email = this.normalizeEmail(dto.email);
    const genericResponse: ForgotPasswordResponse = {
      message: GENERIC_FORGOT_PASSWORD_MESSAGE,
      expiresInMinutes: OTP_EXPIRES_MINUTES,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
      },
    });

    if (!user) {
      return genericResponse;
    }

    if (user.role !== UserRole.LEARNER) {
      this.logger.warn(
        `Blocked public forgot-password OTP request targeting non-learner account (userId=${user.id}, role=${user.role}).`,
      );
      return genericResponse;
    }

    const now = new Date();

    // Cooldown 60 giây trên từng tài khoản để chống spam hộp thư Gmail của người học
    const latestActiveOtp = await this.prisma.passwordResetOtp.findFirst({
      where: {
        userId: user.id,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true },
    });

    if (
      latestActiveOtp &&
      now.getTime() - latestActiveOtp.createdAt.getTime() <
        OTP_RESEND_COOLDOWN_MS
    ) {
      return genericResponse;
    }

    // Dọn các bản ghi OTP quá hạn/đã dùng hơn 24 giờ và hủy các mã OTP cũ chưa dùng
    await this.prisma.passwordResetOtp.deleteMany({
      where: {
        userId: user.id,
        OR: [
          {
            expiresAt: {
              lt: new Date(now.getTime() - REVOKED_SESSION_RETENTION_MS),
            },
          },
          {
            consumedAt: {
              lt: new Date(now.getTime() - REVOKED_SESSION_RETENTION_MS),
            },
          },
        ],
      },
    });

    await this.prisma.passwordResetOtp.updateMany({
      where: {
        userId: user.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    const otpCode = String(randomInt(100000, 1000000));
    const otpHash = this.hashOtp(user.id, otpCode);
    const expiresAt = new Date(now.getTime() + OTP_EXPIRES_MS);

    const createdOtp = await this.prisma.passwordResetOtp.create({
      data: {
        userId: user.id,
        otpHash,
        expiresAt,
        requestedIp: meta.ipAddress?.slice(0, 64) ?? null,
      },
      select: { id: true },
    });

    try {
      await this.mailService.sendPasswordResetOtpEmail({
        toEmail: user.email,
        fullName: user.fullName,
        otpCode,
        expiresInMinutes: OTP_EXPIRES_MINUTES,
      });
    } catch (err) {
      // Nếu gửi mail thất bại, xóa bản ghi OTP vừa tạo để người dùng không bị kẹt cooldown 60s
      await this.prisma.passwordResetOtp
        .delete({ where: { id: createdOtp.id } })
        .catch(() => undefined);
      throw err;
    }

    return genericResponse;
  }

  private async validateActiveOtpOrRecordFailure(
    userId: string,
    candidateOtp: string,
  ): Promise<{ id: string }> {
    const now = new Date();
    const activeOtp = await this.prisma.passwordResetOtp.findFirst({
      where: {
        userId,
        consumedAt: null,
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        otpHash: true,
        attemptCount: true,
      },
    });

    if (!activeOtp || activeOtp.attemptCount >= MAX_OTP_ATTEMPTS) {
      throw new BadRequestException(INVALID_OR_EXPIRED_OTP_MESSAGE);
    }

    const isMatch = this.verifyOtpHashTimingSafe(
      activeOtp.otpHash,
      userId,
      candidateOtp,
    );

    if (!isMatch) {
      const nextAttempts = activeOtp.attemptCount + 1;
      const shouldInvalidate = nextAttempts >= MAX_OTP_ATTEMPTS;

      await this.prisma.passwordResetOtp.update({
        where: { id: activeOtp.id },
        data: {
          attemptCount: { increment: 1 },
          ...(shouldInvalidate ? { consumedAt: now } : {}),
        },
      });

      if (shouldInvalidate) {
        throw new BadRequestException(
          'Bạn đã nhập sai mã OTP quá 5 lần. Mã này đã bị hủy để bảo vệ tài khoản, vui lòng yêu cầu gửi mã OTP mới.',
        );
      }

      throw new BadRequestException(INVALID_OR_EXPIRED_OTP_MESSAGE);
    }

    return { id: activeOtp.id };
  }

  async verifyResetOtp(
    dto: VerifyResetOtpDto,
  ): Promise<{ valid: true; message: string }> {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true },
    });

    // Chặn tuyệt đối tài khoản không tồn tại hoặc không phải LEARNER (ví dụ ADMIN)
    if (!user || user.role !== UserRole.LEARNER) {
      this.verifyOtpHashTimingSafe(
        this.hashOtp('dummy-user', '000000'),
        'dummy-user',
        dto.otp,
      );
      throw new BadRequestException(INVALID_OR_EXPIRED_OTP_MESSAGE);
    }

    await this.validateActiveOtpOrRecordFailure(user.id, dto.otp);

    return {
      valid: true,
      message: 'Mã xác thực OTP hợp lệ. Vui lòng thiết lập mật khẩu mới.',
    };
  }

  async resetPasswordWithOtp(dto: ResetPasswordDto): Promise<void> {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        role: true,
        passwordHash: true,
      },
    });

    // Bảo vệ lớp 2: Chặn tuyệt đối tài khoản không tồn tại hoặc tài khoản ADMIN
    if (!user || user.role !== UserRole.LEARNER) {
      await argon2
        .verify(await this.getDummyPasswordHash(), dto.newPassword)
        .catch(() => false);
      throw new BadRequestException(INVALID_OR_EXPIRED_OTP_MESSAGE);
    }

    const activeOtp = await this.validateActiveOtpOrRecordFailure(
      user.id,
      dto.otp,
    );

    this.assertPasswordNotEqualEmail(dto.newPassword, user.email);

    const isSameAsOld = await argon2.verify(
      user.passwordHash,
      dto.newPassword,
    );
    if (isSameAsOld) {
      throw new BadRequestException(
        'Mật khẩu mới phải khác mật khẩu cũ gần nhất của bạn.',
      );
    }

    const newPasswordHash = await argon2.hash(dto.newPassword, ARGON2_OPTIONS);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetOtp.updateMany({
        where: {
          id: activeOtp.id,
          consumedAt: null,
          attemptCount: { lt: MAX_OTP_ATTEMPTS },
        },
        data: { consumedAt: now },
      });

      if (consumed.count !== 1) {
        throw new BadRequestException(
          'Mã xác thực OTP đã được sử dụng hoặc hết hạn.',
        );
      }

      await tx.passwordResetOtp.updateMany({
        where: {
          userId: user.id,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: newPasswordHash },
      });

      // Thu hồi toàn bộ phiên đăng nhập cũ của học viên trên mọi thiết bị
      await tx.refreshSession.updateMany({
        where: {
          userId: user.id,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
    });
  }
}

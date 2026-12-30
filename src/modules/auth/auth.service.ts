import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { EnglishLevel, Prisma, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomUUID } from 'crypto';
import { parseDurationToSeconds } from '../../common/utils/duration.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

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
  jti: string;
  type: 'refresh';
}

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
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

@Injectable()
export class AuthService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresInSeconds: number;
  private readonly refreshExpiresInSeconds: number;
  private dummyPasswordHashPromise: Promise<string> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    configService: ConfigService,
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

  /**
   * Hash giả dùng để luôn chạy argon2.verify khi email không tồn tại,
   * giúp thời gian phản hồi đăng nhập đồng đều và chống dò tài khoản qua timing.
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
    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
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
        jti: randomUUID(),
        type: 'refresh' as const,
      },
      {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiresInSeconds,
      },
    );

    const expiresAt = new Date(Date.now() + this.refreshExpiresInSeconds * 1000);

    // Dọn các phiên đã hết hạn hoặc đã thu hồi quá 24 giờ của user để bảng refresh_sessions không phình vô hạn
    const now = new Date();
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

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi hoặc hết hạn.');
    }

    // Thu hồi token cũ một cách nguyên tử trước khi cấp cặp token mới (chống race condition xoay vòng 2 lần)
    const revoked = await this.prisma.refreshSession.updateMany({
      where: {
        id: session.id,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    if (revoked.count !== 1) {
      throw new UnauthorizedException('Phiên đăng nhập đã được làm mới hoặc thu hồi.');
    }

    return this.issueTokensAndSession(session.user, meta);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) {
      return;
    }

    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshSession.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Mật khẩu mới phải khác mật khẩu hiện tại.',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      throw new UnauthorizedException('Tài khoản không tồn tại.');
    }

    const isCurrentValid = await argon2.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!isCurrentValid) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác.');
    }

    const newPasswordHash = await argon2.hash(dto.newPassword, ARGON2_OPTIONS);
    const now = new Date();

    // Cập nhật mật khẩu và thu hồi toàn bộ phiên cũ trong cùng 1 transaction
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
    ]);
  }
}

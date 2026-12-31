import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserRole } from '@prisma/client';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator';
import { PrismaService } from '../../../prisma/prisma.service';

export interface AccessTokenPayload {
  sub: string;
  sid?: string;
  email: string;
  role: UserRole;
  type: 'access';
}

function extractJwtFromCookieOrHeader(req: Request): string | null {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  if (cookies?.access_token) {
    return cookies.access_token;
  }
  return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: extractJwtFromCookieOrHeader,
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    if (payload.type !== 'access' || !payload.sub || !payload.sid) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ.');
    }

    // Kiểm tra tức thời trạng thái phiên đăng nhập (sid) gắn với access_token:
    // Khi Admin hoặc Learner đăng xuất, đổi mật khẩu hoặc đặt lại mật khẩu,
    // access_token bị vô hiệu hóa ngay lập tức (0 giây) trên mọi thiết bị.
    const session = await this.prisma.refreshSession.findUnique({
      where: { id: payload.sid },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: {
          select: { id: true, email: true, role: true },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt !== null ||
      session.expiresAt <= new Date() ||
      !session.user
    ) {
      throw new UnauthorizedException(
        'Phiên đăng nhập đã hết hạn hoặc đã bị thu hồi.',
      );
    }

    return {
      userId: session.user.id,
      email: session.user.email,
      role: session.user.role,
    };
  }
}

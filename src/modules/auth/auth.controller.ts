import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AuthService, type AuthTokenBundle } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyResetOtpDto } from './dto/verify-reset-otp.dto';

function extractAccessTokenFromRequest(req: Request): string | undefined {
  const cookies = req.cookies as Record<string, string | undefined> | undefined;
  if (cookies?.access_token) {
    return cookies.access_token;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim() || undefined;
  }
  return undefined;
}

@Controller('auth')
export class AuthController {
  private readonly cookieSecure: boolean;

  constructor(
    private readonly authService: AuthService,
    configService: ConfigService,
  ) {
    this.cookieSecure = configService.get<boolean>('COOKIE_SECURE', false);
  }

  private getSessionMeta(req: Request) {
    return {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    };
  }

  private setAuthCookies(res: Response, bundle: AuthTokenBundle): void {
    const common = {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: 'lax' as const,
      path: '/',
    };

    res.cookie('access_token', bundle.accessToken, {
      ...common,
      maxAge: bundle.accessExpiresInSeconds * 1000,
    });

    res.cookie('refresh_token', bundle.refreshToken, {
      ...common,
      maxAge: bundle.refreshExpiresInSeconds * 1000,
    });
  }

  private clearAuthCookies(res: Response): void {
    const common = {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: 'lax' as const,
      path: '/',
    };
    res.clearCookie('access_token', common);
    res.clearCookie('refresh_token', common);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    const bundle = await this.authService.register(dto, this.getSessionMeta(req));
    // Thu hồi phiên cũ nếu trình duyệt đang giữ cookie của một tài khoản khác trước khi đăng ký
    if (cookies?.refresh_token) {
      await this.authService
        .logout(cookies.refresh_token, extractAccessTokenFromRequest(req))
        .catch(() => undefined);
    }
    this.setAuthCookies(res, bundle);
    return {
      message: 'Đăng ký tài khoản thành công.',
      user: bundle.user,
    };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    const bundle = await this.authService.login(dto, this.getSessionMeta(req));
    // Thu hồi phiên cũ nếu người dùng chuyển đổi giữa tài khoản Admin <-> Learner trên cùng trình duyệt
    if (cookies?.refresh_token) {
      await this.authService
        .logout(cookies.refresh_token, extractAccessTokenFromRequest(req))
        .catch(() => undefined);
    }
    this.setAuthCookies(res, bundle);
    return {
      message: 'Đăng nhập thành công.',
      user: bundle.user,
    };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    try {
      const bundle = await this.authService.refresh(
        cookies?.refresh_token,
        this.getSessionMeta(req),
      );
      this.setAuthCookies(res, bundle);
      return {
        message: 'Làm mới phiên đăng nhập thành công.',
        user: bundle.user,
      };
    } catch (err) {
      this.clearAuthCookies(res);
      throw err;
    }
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    await this.authService.logout(
      cookies?.refresh_token,
      extractAccessTokenFromRequest(req),
    );
    this.clearAuthCookies(res);
    return {
      message: 'Đăng xuất thành công.',
    };
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.changePassword(user.userId, dto);
    this.clearAuthCookies(res);
    return {
      message:
        'Đổi mật khẩu thành công. Tất cả phiên đăng nhập cũ đã được thu hồi, vui lòng đăng nhập lại bằng mật khẩu mới.',
    };
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Req() req: Request,
  ) {
    return this.authService.requestPasswordResetOtp(
      dto,
      this.getSessionMeta(req),
    );
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify-reset-otp')
  async verifyResetOtp(@Body() dto: VerifyResetOtpDto) {
    return this.authService.verifyResetOtp(dto);
  }

  @Public()
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.resetPasswordWithOtp(dto);
    this.clearAuthCookies(res);
    return {
      message:
        'Đặt lại mật khẩu mới thành công. Toàn bộ phiên đăng nhập cũ đã được thu hồi, vui lòng đăng nhập bằng mật khẩu mới.',
    };
  }
}

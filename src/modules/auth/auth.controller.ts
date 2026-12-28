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
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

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
    const bundle = await this.authService.register(dto, this.getSessionMeta(req));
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
    const bundle = await this.authService.login(dto, this.getSessionMeta(req));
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
    const bundle = await this.authService.refresh(
      cookies?.refresh_token,
      this.getSessionMeta(req),
    );
    this.setAuthCookies(res, bundle);
    return {
      message: 'Làm mới phiên đăng nhập thành công.',
      user: bundle.user,
    };
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    await this.authService.logout(cookies?.refresh_token);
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
        'Đổi mật khẩu thành công. Tất cả phiên cũ đã được thu hồi, vui lòng đăng nhập lại bằng mật khẩu mới.',
    };
  }
}

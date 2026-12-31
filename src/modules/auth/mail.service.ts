import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { redactSensitiveText } from '../../common/utils/security.util';

export interface SendPasswordResetOtpParams {
  toEmail: string;
  fullName: string | null;
  otpCode: string;
  expiresInMinutes: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly smtpHost: string;
  private readonly smtpPort: number;
  private readonly smtpUser: string;
  private readonly smtpPass: string;
  private readonly smtpFrom: string;
  private transporter: Transporter | null = null;

  constructor(configService: ConfigService) {
    this.smtpHost = configService.get<string>('SMTP_HOST', 'smtp.gmail.com');
    this.smtpPort = configService.get<number>('SMTP_PORT', 465);
    this.smtpUser = configService.get<string>('SMTP_USER', '');
    this.smtpPass = configService.get<string>('SMTP_PASS', '');
    const configuredFrom = configService.get<string>('SMTP_FROM', '');
    this.smtpFrom =
      configuredFrom ||
      (this.smtpUser ? `"LinguaMate" <${this.smtpUser}>` : '');
  }

  isConfigured(): boolean {
    return Boolean(this.smtpHost && this.smtpUser && this.smtpPass);
  }

  private getTransporter(): Transporter {
    if (!this.transporter) {
      this.transporter = nodemailer.createTransport({
        host: this.smtpHost,
        port: this.smtpPort,
        secure: this.smtpPort === 465,
        auth: {
          user: this.smtpUser,
          pass: this.smtpPass,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
      });
    }
    return this.transporter;
  }

  async sendPasswordResetOtpEmail(
    params: SendPasswordResetOtpParams,
  ): Promise<void> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Dịch vụ gửi email khôi phục mật khẩu chưa được cấu hình trên máy chủ (thiếu SMTP_USER / SMTP_PASS).',
      );
    }

    const greetingName = params.fullName
      ? escapeHtml(params.fullName)
      : 'Học viên LinguaMate';
    const plainName = params.fullName || 'Học viên LinguaMate';

    const subject = `[LinguaMate] Mã OTP khôi phục mật khẩu của bạn (${params.otpCode})`;

    const text = [
      `Xin chào ${plainName},`,
      '',
      'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản học viên LinguaMate của bạn.',
      `Mã xác thực OTP (6 chữ số) của bạn là: ${params.otpCode}`,
      '',
      `Mã có hiệu lực trong vòng ${params.expiresInMinutes} phút và chỉ sử dụng được 1 lần.`,
      'Tuyệt đối không chia sẻ mã này cho bất kỳ ai. Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.',
      '',
      'Trân trọng,',
      'Đội ngũ LinguaMate',
    ].join('\n');

    const html = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff; color: #0f172a;">
        <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 18px;">
          <div style="background-color: #0284c7; color: #ffffff; font-weight: 700; font-size: 14px; padding: 8px 10px; border-radius: 8px; display: inline-block;">LM</div>
          <span style="font-size: 18px; font-weight: 700; color: #0284c7;">LinguaMate</span>
        </div>
        <h2 style="font-size: 18px; margin: 0 0 12px;">Khôi phục mật khẩu tài khoản Học viên</h2>
        <p style="font-size: 14px; line-height: 1.6; margin: 0 0 16px;">
          Xin chào <strong>${greetingName}</strong>,<br/>
          Bạn vừa yêu cầu mã xác thực để đặt lại mật khẩu trên hệ thống <strong>LinguaMate</strong>. Vui lòng nhập mã OTP gồm 6 chữ số dưới đây:
        </p>
        <div style="text-align: center; margin: 20px 0; padding: 18px; background-color: #f0f9ff; border: 1px dashed #38bdf8; border-radius: 10px;">
          <span style="font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #0369a1; font-family: 'Courier New', monospace;">
            ${escapeHtml(params.otpCode)}
          </span>
        </div>
        <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 12px;">
          • Mã OTP này có hiệu lực trong <strong>${params.expiresInMinutes} phút</strong> và sẽ tự động hủy sau khi sử dụng hoặc khi nhập sai quá 5 lần.<br/>
          • Để bảo vệ tài khoản, tuyệt đối <strong>không chia sẻ</strong> mã này cho bất kỳ ai.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 18px 0;" />
        <p style="font-size: 12px; color: #64748b; margin: 0;">
          Nếu bạn không thực hiện yêu cầu này, tài khoản của bạn vẫn an toàn — bạn chỉ cần bỏ qua email này.
        </p>
      </div>
    `;

    try {
      await this.getTransporter().sendMail({
        from: this.smtpFrom,
        to: params.toEmail,
        subject,
        text,
        html,
      });
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : 'Unknown SMTP error';
      this.logger.error(
        `Failed sending OTP email via ${this.smtpHost}:${this.smtpPort}: ${redactSensitiveText(rawMsg)}`,
      );
      throw new ServiceUnavailableException(
        'Không thể gửi email mã OTP lúc này. Vui lòng kiểm tra cấu hình Gmail SMTP hoặc thử lại sau ít phút.',
      );
    }
  }
}

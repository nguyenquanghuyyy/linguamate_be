import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

export interface DailyQuotaStatus {
  usageDate: string;
  pronunciationUsed: number;
  pronunciationLimit: number;
  pronunciationRemaining: number;
  geminiUsed: number;
  geminiLimit: number;
  geminiRemaining: number;
}

@Injectable()
export class DailyQuotaService {
  private readonly pronunciationLimit: number;
  private readonly geminiLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    this.pronunciationLimit = configService.get<number>(
      'DAILY_PRONUNCIATION_LIMIT',
      20,
    );
    this.geminiLimit = configService.get<number>(
      'DAILY_GEMINI_EXPLANATION_LIMIT',
      30,
    );
  }

  getVietnamDateKey(now = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  }

  async getQuotaStatus(userId: string): Promise<DailyQuotaStatus> {
    const usageDate = this.getVietnamDateKey();
    const record = await this.prisma.dailyUsageQuota.findUnique({
      where: {
        userId_usageDate: {
          userId,
          usageDate,
        },
      },
    });

    const pronunciationUsed = record?.pronunciationCount ?? 0;
    const geminiUsed = record?.geminiExplanationCount ?? 0;

    return {
      usageDate,
      pronunciationUsed,
      pronunciationLimit: this.pronunciationLimit,
      pronunciationRemaining: Math.max(
        0,
        this.pronunciationLimit - pronunciationUsed,
      ),
      geminiUsed,
      geminiLimit: this.geminiLimit,
      geminiRemaining: Math.max(0, this.geminiLimit - geminiUsed),
    };
  }

  /**
   * Kiểm tra và tăng bộ đếm lượt chấm phát âm một cách nguyên tử (atomic) ở Backend (PHẦN VI.4).
   */
  async consumePronunciationQuotaOrThrow(
    userId: string,
  ): Promise<DailyQuotaStatus> {
    const usageDate = this.getVietnamDateKey();

    // Tạo bản ghi ngày hôm nay an toàn dưới request đồng thời (skipDuplicates tránh lỗi P2002)
    await this.prisma.dailyUsageQuota.createMany({
      data: [
        {
          userId,
          usageDate,
          pronunciationCount: 0,
          geminiExplanationCount: 0,
        },
      ],
      skipDuplicates: true,
    });

    const updated = await this.prisma.dailyUsageQuota.updateMany({
      where: {
        userId,
        usageDate,
        pronunciationCount: {
          lt: this.pronunciationLimit,
        },
      },
      data: {
        pronunciationCount: {
          increment: 1,
        },
      },
    });

    if (updated.count === 0) {
      throw new HttpException(
        `Bạn đã dùng hết giới hạn ${this.pronunciationLimit} lượt chấm phát âm trong ngày hôm nay (${usageDate}). Vui lòng quay lại vào ngày mai.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return this.getQuotaStatus(userId);
  }

  async refundPronunciationQuota(
    userId: string,
    usageDate = this.getVietnamDateKey(),
  ): Promise<void> {
    await this.prisma.dailyUsageQuota.updateMany({
      where: {
        userId,
        usageDate,
        pronunciationCount: { gt: 0 },
      },
      data: {
        pronunciationCount: { decrement: 1 },
      },
    });
  }

  /**
   * Kiểm tra và tăng bộ đếm lượt giải thích Gemini một cách nguyên tử ở Backend (PHẦN VI.4).
   */
  async consumeGeminiQuotaOrThrow(userId: string): Promise<DailyQuotaStatus> {
    const usageDate = this.getVietnamDateKey();

    await this.prisma.dailyUsageQuota.createMany({
      data: [
        {
          userId,
          usageDate,
          pronunciationCount: 0,
          geminiExplanationCount: 0,
        },
      ],
      skipDuplicates: true,
    });

    const updated = await this.prisma.dailyUsageQuota.updateMany({
      where: {
        userId,
        usageDate,
        geminiExplanationCount: {
          lt: this.geminiLimit,
        },
      },
      data: {
        geminiExplanationCount: {
          increment: 1,
        },
      },
    });

    if (updated.count === 0) {
      throw new HttpException(
        `Bạn đã dùng hết giới hạn ${this.geminiLimit} lượt giải thích AI trong ngày hôm nay (${usageDate}). Điểm Azure của bạn vẫn được giữ nguyên, vui lòng quay lại vào ngày mai.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return this.getQuotaStatus(userId);
  }

  async refundGeminiQuota(
    userId: string,
    usageDate = this.getVietnamDateKey(),
  ): Promise<void> {
    await this.prisma.dailyUsageQuota.updateMany({
      where: {
        userId,
        usageDate,
        geminiExplanationCount: { gt: 0 },
      },
      data: {
        geminiExplanationCount: { decrement: 1 },
      },
    });
  }
}

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { WordAssessmentItem } from '../pronunciation/providers/azure-speech.provider';
import {
  HistoryPeriodFilter,
  QueryHistoryDto,
} from './dto/query-history.dto';

const HISTORY_LIST_SELECT = {
  id: true,
  sentenceId: true,
  recognizedText: true,
  accuracyScore: true,
  fluencyScore: true,
  completenessScore: true,
  pronunciationScore: true,
  durationSeconds: true,
  wordAssessments: true,
  aiExplanationStatus: true,
  aiExplanationVi: true,
  aiExplainedAt: true,
  aiErrorMessage: true,
  processingTimeMs: true,
  createdAt: true,
  sentence: {
    select: {
      id: true,
      code: true,
      content: true,
      phoneticIpa: true,
      vietnameseMeaning: true,
      topic: true,
      level: true,
    },
  },
} as const;

@Injectable()
export class LearningHistoryService {
  constructor(private readonly prisma: PrismaService) {}

  private resolvePeriodStart(period: HistoryPeriodFilter): Date | undefined {
    const now = new Date();
    if (period === HistoryPeriodFilter.TODAY) {
      // Mốc 00:00:00 hôm nay theo giờ Việt Nam (UTC+7)
      const vnDateStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(now);
      return new Date(`${vnDateStr}T00:00:00+07:00`);
    }
    if (period === HistoryPeriodFilter.SEVEN_DAYS) {
      return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    }
    if (period === HistoryPeriodFilter.THIRTY_DAYS) {
      return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    return undefined;
  }

  /**
   * PRON-07: Danh sách lịch sử luyện phát âm của CHÍNH tài khoản đang đăng nhập.
   */
  async listPronunciationHistory(userId: string, query: QueryHistoryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 15;
    const skip = (page - 1) * limit;
    const periodStart = this.resolvePeriodStart(
      query.period ?? HistoryPeriodFilter.ALL,
    );

    const where: Prisma.PronunciationAttemptWhereInput = {
      userId,
      ...(periodStart ? { createdAt: { gte: periodStart } } : {}),
      ...(query.sentenceId ? { sentenceId: query.sentenceId } : {}),
      ...(query.topic || query.level
        ? {
            sentence: {
              ...(query.topic ? { topic: query.topic } : {}),
              ...(query.level ? { level: query.level } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.pronunciationAttempt.findMany({
        where,
        select: HISTORY_LIST_SELECT,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.pronunciationAttempt.count({ where }),
    ]);

    const items = rows.map((row) => {
      const words = Array.isArray(row.wordAssessments)
        ? (row.wordAssessments as unknown as WordAssessmentItem[])
        : [];
      const problemWords = words.filter((w) => w.isProblem);
      return {
        id: row.id,
        sentenceId: row.sentenceId,
        sentence: row.sentence,
        recognizedText: row.recognizedText,
        scores: {
          accuracyScore: row.accuracyScore,
          fluencyScore: row.fluencyScore,
          completenessScore: row.completenessScore,
          pronunciationScore: row.pronunciationScore,
        },
        durationSeconds: row.durationSeconds,
        problemWordCount: problemWords.length,
        aiExplanation: {
          status: row.aiExplanationStatus,
          hasContent: Boolean(row.aiExplanationVi),
          explainedAt: row.aiExplainedAt,
          errorMessage: row.aiErrorMessage,
        },
        processingTimeMs: row.processingTimeMs,
        createdAt: row.createdAt,
      };
    });

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /**
   * PRON-07: Xem chi tiết 1 lần luyện + các lần luyện cùng câu để so sánh tiến bộ.
   * Chặn tuyệt đối truy cập chéo tài khoản (403 Forbidden).
   */
  async getPronunciationHistoryDetail(attemptId: string, userId: string) {
    const attempt = await this.prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
      select: {
        ...HISTORY_LIST_SELECT,
        userId: true,
      },
    });

    if (!attempt) {
      throw new NotFoundException('Không tìm thấy bản ghi lịch sử luyện tập.');
    }

    if (attempt.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền xem lịch sử luyện tập của tài khoản khác.',
      );
    }

    // Lấy tối đa 10 lần luyện gần nhất của chính user trên CÙNG câu mẫu để so sánh kết quả
    const sameSentenceAttempts =
      await this.prisma.pronunciationAttempt.findMany({
        where: {
          userId,
          sentenceId: attempt.sentenceId,
        },
        select: {
          id: true,
          pronunciationScore: true,
          accuracyScore: true,
          fluencyScore: true,
          completenessScore: true,
          aiExplanationStatus: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

    const words = Array.isArray(attempt.wordAssessments)
      ? (attempt.wordAssessments as unknown as WordAssessmentItem[])
      : [];
    const problemWords = words.filter((w) => w.isProblem);

    return {
      attempt: {
        id: attempt.id,
        sentenceId: attempt.sentenceId,
        sentence: attempt.sentence,
        recognizedText: attempt.recognizedText,
        scores: {
          accuracyScore: attempt.accuracyScore,
          fluencyScore: attempt.fluencyScore,
          completenessScore: attempt.completenessScore,
          pronunciationScore: attempt.pronunciationScore,
        },
        durationSeconds: attempt.durationSeconds,
        words,
        problemWords,
        aiExplanation: {
          status: attempt.aiExplanationStatus,
          contentVi: attempt.aiExplanationVi,
          explainedAt: attempt.aiExplainedAt,
          errorMessage: attempt.aiErrorMessage,
        },
        processingTimeMs: attempt.processingTimeMs,
        createdAt: attempt.createdAt,
      },
      sameSentenceComparison: sameSentenceAttempts,
    };
  }
}

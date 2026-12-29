import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AiTutorCategory, EnglishLevel, MessageRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DailyQuotaService } from '../pronunciation/daily-quota.service';
import { AskAiTutorDto } from './dto/ai-tutor.dto';
import {
  AI_TUTOR_QA_SYSTEM_INSTRUCTION,
  buildAiTutorQaPrompt,
} from './prompts/ai-tutor-qa.prompt';
import {
  buildPronunciationExplanationPrompt,
  PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION,
  type PronunciationExplanationPromptInput,
} from './prompts/pronunciation-explanation.prompt';
import {
  GEMINI_PROVIDER,
  type IGeminiProvider,
} from './providers/gemini.provider';

export interface ExpressionSuggestionResult {
  naturalExpressionEn: string;
  explanationVi: string;
  alternativesEn: string[];
}

@Injectable()
export class AiTutorService {
  constructor(
    @Inject(GEMINI_PROVIDER)
    private readonly geminiProvider: IGeminiProvider,
    private readonly prisma?: PrismaService,
    private readonly dailyQuota?: DailyQuotaService,
  ) {}

  assertConfigured(): void {
    this.geminiProvider.assertConfigured();
  }

  async explainPronunciation(input: PronunciationExplanationPromptInput) {
    const userPrompt = buildPronunciationExplanationPrompt(input);
    return this.geminiProvider.generateText({
      systemInstruction: PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION,
      userPrompt,
    });
  }

  /**
   * CONV-04: Gợi ý cách diễn đạt tiếng Anh Mỹ tự nhiên hơn dựa trên câu người học vừa nói trong hội thoại.
   */
  async suggestNaturalExpression(params: {
    scenarioTitleVi: string;
    aiRoleVi: string;
    learnerLevel: EnglishLevel;
    previousAiLine?: string;
    learnerUtterance: string;
  }): Promise<ExpressionSuggestionResult> {
    const systemInstruction = `Bạn là huấn luyện viên giao tiếp tiếng Anh Mỹ (en-US).
Hãy phân tích câu người học vừa nói và trả về ĐÚNG ĐỊNH DẠNG JSON hợp lệ (không bọc markdown, không thêm văn bản ngoài JSON) với 3 trường:
{
  "naturalExpressionEn": "1 câu diễn đạt tiếng Anh Mỹ tự nhiên, lịch sự và đúng ngữ cảnh nhất",
  "explanationVi": "Giải thích ngắn gọn 1-2 câu bằng tiếng Việt vì sao nên diễn đạt như vậy hoặc điểm cần chỉnh trong câu gốc",
  "alternativesEn": ["Cách nói thay thế tự nhiên 1", "Cách nói thay thế tự nhiên 2"]
}`;

    const userPrompt = [
      `Tình huống hội thoại: ${params.scenarioTitleVi} (Vai AI: ${params.aiRoleVi})`,
      `Trình độ người học: ${params.learnerLevel}`,
      params.previousAiLine
        ? `Câu AI nói ngay trước đó: "${params.previousAiLine}"`
        : '',
      `Câu người học vừa nói: "${params.learnerUtterance}"`,
    ]
      .filter(Boolean)
      .join('\n');

    const res = await this.geminiProvider.generateText({
      systemInstruction,
      userPrompt,
    });

    const cleaned = res.text
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    try {
      const parsed = JSON.parse(cleaned) as Partial<ExpressionSuggestionResult>;
      if (
        typeof parsed.naturalExpressionEn === 'string' &&
        typeof parsed.explanationVi === 'string'
      ) {
        return {
          naturalExpressionEn: parsed.naturalExpressionEn.trim(),
          explanationVi: parsed.explanationVi.trim(),
          alternativesEn: Array.isArray(parsed.alternativesEn)
            ? parsed.alternativesEn
                .map((s) => String(s).trim())
                .filter(Boolean)
                .slice(0, 3)
            : [],
        };
      }
    } catch {
      // Fallback an toàn nếu LLM trả văn bản thường thay vì JSON thuần
    }

    return {
      naturalExpressionEn: params.learnerUtterance,
      explanationVi: res.text.slice(0, 500),
      alternativesEn: [],
    };
  }

  // ==========================================
  // AI-01: HỎI ĐÁP VỚI GIA SƯ AI (THREADS & Q&A)
  // ==========================================

  private requireDeps() {
    if (!this.prisma || !this.dailyQuota) {
      throw new Error('PrismaService and DailyQuotaService are required');
    }
    return { prisma: this.prisma, dailyQuota: this.dailyQuota };
  }

  async listThreads(userId: string) {
    const { prisma, dailyQuota } = this.requireDeps();
    const [threads, quota] = await Promise.all([
      prisma.aiTutorThread.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
        take: 30,
        include: {
          _count: { select: { messages: true } },
        },
      }),
      dailyQuota.getQuotaStatus(userId),
    ]);

    return {
      items: threads.map((t) => ({
        id: t.id,
        title: t.title,
        category: t.category,
        messageCount: t._count.messages,
        createdAt: t.createdAt,
        updatedAt: t.updatedAt,
      })),
      quota,
    };
  }

  async getThreadDetail(userId: string, threadId: string) {
    const { prisma } = this.requireDeps();
    const thread = await prisma.aiTutorThread.findUnique({
      where: { id: threadId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 200,
        },
      },
    });

    if (!thread) {
      throw new NotFoundException('Không tìm thấy cuộc hội thoại hỏi đáp.');
    }
    if (thread.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập cuộc hỏi đáp của tài khoản khác.',
      );
    }

    return {
      thread: {
        id: thread.id,
        title: thread.title,
        category: thread.category,
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt,
        messages: thread.messages,
      },
    };
  }

  async deleteThread(userId: string, threadId: string) {
    const { prisma } = this.requireDeps();
    const thread = await prisma.aiTutorThread.findUnique({
      where: { id: threadId },
      select: { id: true, userId: true },
    });

    if (!thread) {
      throw new NotFoundException('Không tìm thấy cuộc hội thoại hỏi đáp.');
    }
    if (thread.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền xóa cuộc hỏi đáp của tài khoản khác.',
      );
    }

    await prisma.aiTutorThread.delete({ where: { id: threadId } });
    return { deleted: true };
  }

  async askQuestion(userId: string, dto: AskAiTutorDto) {
    const { prisma, dailyQuota } = this.requireDeps();
    this.assertConfigured();

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { englishLevel: true },
    });
    const learnerLevel = user?.englishLevel ?? EnglishLevel.BEGINNER;
    const category = dto.category ?? AiTutorCategory.GENERAL;

    let recentHistory: Array<{ role: 'USER' | 'ASSISTANT'; content: string }> =
      [];
    let existingThreadId: string | null = null;

    if (dto.threadId) {
      const existing = await prisma.aiTutorThread.findUnique({
        where: { id: dto.threadId },
        include: {
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 6,
          },
        },
      });
      if (!existing) {
        throw new NotFoundException('Không tìm thấy cuộc hội thoại hỏi đáp.');
      }
      if (existing.userId !== userId) {
        throw new ForbiddenException(
          'Bạn không có quyền gửi câu hỏi vào cuộc trò chuyện của tài khoản khác.',
        );
      }
      existingThreadId = existing.id;
      recentHistory = existing.messages.reverse().map((m) => ({
        role: m.role,
        content: m.content,
      }));
    }

    // Trừ 1 lượt Gemini trong ngày ở Backend (atomic), tự hoàn lại nếu Gemini gặp sự cố
    const consumedQuota = await dailyQuota.consumeGeminiQuotaOrThrow(userId);
    const consumedUsageDate = consumedQuota.usageDate;

    let answerText: string;
    try {
      const prompt = buildAiTutorQaPrompt({
        category,
        learnerLevel,
        question: dto.question,
        recentHistory,
      });
      const res = await this.geminiProvider.generateText({
        systemInstruction: AI_TUTOR_QA_SYSTEM_INSTRUCTION,
        userPrompt: prompt,
      });
      answerText = res.text;
    } catch (err) {
      await dailyQuota
        .refundGeminiQuota(userId, consumedUsageDate)
        .catch(() => {});
      throw err;
    }

    const trimmedQuestion = dto.question.trim();
    const autoTitle =
      trimmedQuestion.length > 60
        ? `${trimmedQuestion.slice(0, 57)}...`
        : trimmedQuestion;

    let saved;
    try {
      saved = await prisma.$transaction(async (tx) => {
        const thread = existingThreadId
          ? await tx.aiTutorThread.update({
              where: { id: existingThreadId },
              data: { updatedAt: new Date() },
            })
          : await tx.aiTutorThread.create({
              data: {
                userId,
                title: autoTitle,
                category,
              },
            });

        const userMessage = await tx.aiTutorMessage.create({
          data: {
            threadId: thread.id,
            role: MessageRole.USER,
            content: trimmedQuestion,
          },
        });

        const assistantMessage = await tx.aiTutorMessage.create({
          data: {
            threadId: thread.id,
            role: MessageRole.ASSISTANT,
            content: answerText,
          },
        });

        return { thread, userMessage, assistantMessage };
      });
    } catch (dbErr) {
      await dailyQuota
        .refundGeminiQuota(userId, consumedUsageDate)
        .catch(() => {});
      throw dbErr;
    }

    const quota = await dailyQuota.getQuotaStatus(userId);

    return {
      thread: {
        id: saved.thread.id,
        title: saved.thread.title,
        category: saved.thread.category,
        updatedAt: saved.thread.updatedAt,
      },
      userMessage: saved.userMessage,
      assistantMessage: saved.assistantMessage,
      quota,
    };
  }
}

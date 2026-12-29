import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AiExplanationStatus,
  LearningModuleType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTutorService } from '../ai-tutor/ai-tutor.service';
import { SampleSentencesService } from '../sample-sentences/sample-sentences.service';
import { AudioNormalizerService } from './audio-normalizer.service';
import { DailyQuotaService } from './daily-quota.service';
import {
  AZURE_SPEECH_PROVIDER,
  type IAzureSpeechProvider,
  type WordAssessmentItem,
} from './providers/azure-speech.provider';

const ATTEMPT_SELECT = {
  id: true,
  userId: true,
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
      focusSounds: true,
      topic: true,
      level: true,
    },
  },
} as const;

@Injectable()
export class PronunciationService {
  private readonly explainingAttemptIds = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly sampleSentencesService: SampleSentencesService,
    private readonly audioNormalizer: AudioNormalizerService,
    private readonly dailyQuota: DailyQuotaService,
    private readonly aiTutorService: AiTutorService,
    @Inject(AZURE_SPEECH_PROVIDER)
    private readonly azureSpeech: IAzureSpeechProvider,
  ) {}

  async getQuotaStatus(userId: string) {
    return this.dailyQuota.getQuotaStatus(userId);
  }

  /**
   * Luồng bắt buộc Giai đoạn 3 (PRON-03, PRON-04, PRON-06):
   * 1. Kiểm tra câu mẫu tồn tại
   * 2. Kiểm tra cấu hình Azure
   * 3. Kiểm tra & chuẩn hóa audio bằng FFmpeg (WAV PCM, 16 kHz, Mono, <= 30s) + xóa file tạm
   * 4. Kiểm tra và trừ hạn mức lượt chấm trong ngày ở Backend
   * 5. Gọi Azure AI Speech Pronunciation Assessment (en-US)
   * 6. LƯU NGAY kết quả Azure vào PostgreSQL (aiExplanationStatus = PENDING, độc lập với Gemini)
   * 7. Trả kết quả điểm và hạn mức còn lại cho Frontend
   */
  async assessSentenceAudio(params: {
    userId: string;
    sentenceId: string;
    audioBuffer: Buffer;
  }) {
    const startedAt = Date.now();

    // 1. Xác nhận câu mẫu hoạt động (404 nếu không tồn tại)
    const sentence = await this.sampleSentencesService.findOneById(
      params.sentenceId,
    );

    // 2. Xác nhận Azure đã cấu hình trước khi tiêu tốn quota của học viên
    this.azureSpeech.assertConfigured();

    // 3. Kiểm tra magic bytes, chuẩn hóa FFmpeg 16 kHz Mono <= 30s và tự xóa file tạm
    const normalized = await this.audioNormalizer.normalizeToAzureWav(
      params.audioBuffer,
    );

    // 4. Kiểm tra và ghi nhận lượt dùng trong ngày (atomic ở PostgreSQL)
    let quotaStatus = await this.dailyQuota.consumePronunciationQuotaOrThrow(
      params.userId,
    );
    const consumedUsageDate = quotaStatus.usageDate;

    // 5. Gửi audio chuẩn hóa sang Azure AI Speech
    let azureResult;
    try {
      azureResult = await this.azureSpeech.assessPronunciation({
        wavBuffer: normalized.wavBuffer,
        referenceText: sentence.content,
        language: 'en-US',
      });
    } catch (error) {
      // Hoàn lại 1 lượt nếu lỗi không phải do dữ liệu người dùng (timeout 504, 502, 503, Azure 429)
      if (!(error instanceof BadRequestException)) {
        await this.dailyQuota.refundPronunciationQuota(
          params.userId,
          consumedUsageDate,
        );
      }
      throw error;
    }

    const processingTimeMs = Date.now() - startedAt;

    // 6. Lưu kết quả Azure vào PostgreSQL NGAY LẬP TỨC (không đợi Gemini)
    const problemWords = azureResult.words.filter((w) => w.isProblem);
    const rawAzureSummary = {
      referenceText: sentence.content,
      recognizedText: azureResult.recognizedText,
      accuracyScore: azureResult.accuracyScore,
      fluencyScore: azureResult.fluencyScore,
      completenessScore: azureResult.completenessScore,
      pronunciationScore: azureResult.pronunciationScore,
      azureLatencyMs: azureResult.azureLatencyMs,
      problemWordCount: problemWords.length,
    };

    let attempt;
    try {
      attempt = await this.prisma.$transaction(async (tx) => {
        const createdAttempt = await tx.pronunciationAttempt.create({
          data: {
            userId: params.userId,
            sentenceId: sentence.id,
            recognizedText: azureResult.recognizedText,
            accuracyScore: azureResult.accuracyScore,
            fluencyScore: azureResult.fluencyScore,
            completenessScore: azureResult.completenessScore,
            pronunciationScore: azureResult.pronunciationScore,
            durationSeconds: normalized.durationSeconds,
            wordAssessments:
              azureResult.words as unknown as Prisma.InputJsonValue,
            rawAzureSummary: rawAzureSummary as Prisma.InputJsonValue,
            aiExplanationStatus: AiExplanationStatus.PENDING,
            processingTimeMs,
          },
          select: ATTEMPT_SELECT,
        });

        // PROG-01: Ghi nhận sự kiện hoàn thành vào bảng hoạt động học tập thống nhất
        await tx.learningActivity.create({
          data: {
            userId: params.userId,
            moduleType: LearningModuleType.PRONUNCIATION,
            referenceId: createdAttempt.id,
            score: createdAttempt.pronunciationScore,
            durationSeconds: createdAttempt.durationSeconds,
            metadata: {
              sentenceId: sentence.id,
              sentenceCode: sentence.code,
              topic: sentence.topic,
              level: sentence.level,
            } as Prisma.InputJsonValue,
          },
        });

        return createdAttempt;
      });
    } catch (dbError) {
      await this.dailyQuota
        .refundPronunciationQuota(params.userId, consumedUsageDate)
        .catch(() => {});
      throw dbError;
    }

    quotaStatus = await this.dailyQuota.getQuotaStatus(params.userId);

    return {
      attempt: this.formatAttemptResponse(attempt),
      quota: quotaStatus,
    };
  }

  async getAttemptByIdForUser(attemptId: string, userId: string) {
    const attempt = await this.prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
      select: ATTEMPT_SELECT,
    });

    if (!attempt) {
      throw new NotFoundException('Không tìm thấy kết quả đánh giá phát âm.');
    }

    if (attempt.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập kết quả luyện tập của tài khoản khác.',
      );
    }

    return this.formatAttemptResponse(attempt);
  }

  /**
   * Luồng bắt buộc Giai đoạn 4 (PRON-05, cập nhật PRON-06):
   * Chỉ chạy SAU KHI điểm Azure đã được lưu trong PostgreSQL.
   * - Cập nhật đúng bản ghi cũ, tuyệt đối không tạo bản ghi trùng.
   * - Nếu Gemini lỗi/timeout/hết quota: giữ nguyên toàn bộ điểm Azure, cập nhật aiExplanationStatus = FAILED
   *   và hoàn lại lượt giải thích của người dùng để có thể bấm Thử lại mà không phải chấm lại audio.
   */
  async explainAttemptForUser(attemptId: string, userId: string) {
    const attempt = await this.prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
      select: {
        ...ATTEMPT_SELECT,
        user: {
          select: {
            englishLevel: true,
          },
        },
      },
    });

    if (!attempt) {
      throw new NotFoundException('Không tìm thấy kết quả đánh giá phát âm.');
    }

    if (attempt.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền yêu cầu giải thích cho kết quả của tài khoản khác.',
      );
    }

    // Nếu bản ghi đã có giải thích hoàn chỉnh, trả lại ngay không gọi trùng Gemini và không tốn thêm quota
    if (
      attempt.aiExplanationStatus === AiExplanationStatus.COMPLETED &&
      attempt.aiExplanationVi
    ) {
      const quota = await this.dailyQuota.getQuotaStatus(userId);
      return {
        attempt: this.formatAttemptResponse(attempt),
        quota,
        cached: true,
      };
    }

    // Chống gửi đồng thời 2 yêu cầu giải thích cho cùng 1 bản ghi làm tốn gấp đôi lượt Gemini
    if (this.explainingAttemptIds.has(attempt.id)) {
      throw new ConflictException(
        'Hệ thống đang tạo phần giải thích cho lần luyện này. Vui lòng chờ giây lát.',
      );
    }

    this.explainingAttemptIds.add(attempt.id);
    try {
      // Kiểm tra khóa Gemini trước khi trừ quota học viên
      try {
        this.aiTutorService.assertConfigured();
      } catch (configError) {
        const msg =
          configError instanceof HttpException
            ? configError.message
            : 'Phần giải thích AI tạm thời không khả dụng.';
        await this.prisma.pronunciationAttempt.update({
          where: { id: attempt.id },
          data: {
            aiExplanationStatus: AiExplanationStatus.FAILED,
            aiErrorMessage: msg,
          },
        });
        throw configError;
      }

      // Kiểm tra & trừ 1 lượt giải thích Gemini trong ngày ở Backend
      const consumedQuota =
        await this.dailyQuota.consumeGeminiQuotaOrThrow(userId);
      const consumedUsageDate = consumedQuota.usageDate;

      const words = Array.isArray(attempt.wordAssessments)
        ? (attempt.wordAssessments as unknown as WordAssessmentItem[])
        : [];

      let explanationText: string;
      try {
        const result = await this.aiTutorService.explainPronunciation({
          referenceText: attempt.sentence.content,
          phoneticIpa: attempt.sentence.phoneticIpa,
          vietnameseMeaning: attempt.sentence.vietnameseMeaning,
          focusSounds: attempt.sentence.focusSounds,
          learnerLevel: attempt.user.englishLevel,
          recognizedText: attempt.recognizedText,
          accuracyScore: attempt.accuracyScore,
          fluencyScore: attempt.fluencyScore,
          completenessScore: attempt.completenessScore,
          pronunciationScore: attempt.pronunciationScore,
          words,
        });
        explanationText = result.text;
      } catch (geminiError) {
        // Hoàn lại lượt giải thích của học viên khi dịch vụ Gemini lỗi/timeout/hết quota
        await this.dailyQuota
          .refundGeminiQuota(userId, consumedUsageDate)
          .catch(() => {});

        const errorMessage =
          geminiError instanceof HttpException
            ? geminiError.message
            : 'Phần giải thích AI tạm thời không khả dụng. Điểm Azure của bạn vẫn được lưu nguyên vẹn.';

        // Chỉ cập nhật trạng thái AI trên bản ghi cũ; tuyệt đối không làm mất điểm Azure
        await this.prisma.pronunciationAttempt.update({
          where: { id: attempt.id },
          data: {
            aiExplanationStatus: AiExplanationStatus.FAILED,
            aiErrorMessage: errorMessage,
          },
        });

        throw geminiError;
      }

      let updatedAttempt;
      try {
        updatedAttempt = await this.prisma.pronunciationAttempt.update({
          where: { id: attempt.id },
          data: {
            aiExplanationStatus: AiExplanationStatus.COMPLETED,
            aiExplanationVi: explanationText,
            aiExplainedAt: new Date(),
            aiErrorMessage: null,
          },
          select: ATTEMPT_SELECT,
        });
      } catch (dbError) {
        await this.dailyQuota
          .refundGeminiQuota(userId, consumedUsageDate)
          .catch(() => {});
        throw dbError;
      }

      const quota = await this.dailyQuota.getQuotaStatus(userId);
      return {
        attempt: this.formatAttemptResponse(updatedAttempt),
        quota,
        cached: false,
      };
    } finally {
      this.explainingAttemptIds.delete(attempt.id);
    }
  }

  private formatAttemptResponse(
    attempt: Prisma.PronunciationAttemptGetPayload<{
      select: typeof ATTEMPT_SELECT;
    }>,
  ) {
    const words = Array.isArray(attempt.wordAssessments)
      ? (attempt.wordAssessments as unknown as WordAssessmentItem[])
      : [];
    const problemWords = words.filter((w) => w.isProblem);

    return {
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
    };
  }
}

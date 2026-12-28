import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AiExplanationStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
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
      topic: true,
      level: true,
    },
  },
} as const;

@Injectable()
export class PronunciationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sampleSentencesService: SampleSentencesService,
    private readonly audioNormalizer: AudioNormalizerService,
    private readonly dailyQuota: DailyQuotaService,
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
        await this.dailyQuota.refundPronunciationQuota(params.userId);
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
      attempt = await this.prisma.pronunciationAttempt.create({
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
    } catch (dbError) {
      await this.dailyQuota
        .refundPronunciationQuota(params.userId)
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

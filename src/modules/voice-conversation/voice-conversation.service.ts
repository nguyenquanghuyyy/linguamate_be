import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ConversationSessionStatus,
  LearningModuleType,
  MessageRole,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  AiTutorService,
  type ExpressionSuggestionResult,
} from '../ai-tutor/ai-tutor.service';
import { AudioNormalizerService } from '../pronunciation/audio-normalizer.service';
import { DailyQuotaService } from '../pronunciation/daily-quota.service';
import {
  buildLiveRoleplaySystemInstruction,
  CONVERSATION_SCENARIOS,
  findScenarioByCode,
} from './conversation-scenarios.data';
import {
  StartConversationSessionDto,
  SuggestExpressionDto,
} from './dto/voice-conversation.dto';
import {
  GEMINI_LIVE_PROVIDER,
  type IGeminiLiveProvider,
} from './providers/gemini-live.provider';

@Injectable()
export class VoiceConversationService {
  private readonly logger = new Logger(VoiceConversationService.name);
  private readonly suggestingMessageIds = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audioNormalizer: AudioNormalizerService,
    private readonly dailyQuota: DailyQuotaService,
    private readonly aiTutorService: AiTutorService,
    @Inject(GEMINI_LIVE_PROVIDER)
    private readonly geminiLive: IGeminiLiveProvider,
  ) {}

  /**
   * CONV-01: Danh sách chủ đề, tình huống đóng vai và mức độ khó.
   */
  getScenarios() {
    return {
      scenarios: CONVERSATION_SCENARIOS,
    };
  }

  /**
   * CONV-01 & CONV-02: Cấu hình và khởi tạo phiên hội thoại hai chiều với Gemini Live API.
   */
  async startSession(userId: string, dto: StartConversationSessionDto) {
    const scenario = findScenarioByCode(dto.scenarioCode);
    if (!scenario) {
      throw new BadRequestException('Tình huống hội thoại không hợp lệ.');
    }

    this.geminiLive.assertConfigured();

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { englishLevel: true },
    });
    const level =
      dto.level ?? user?.englishLevel ?? scenario.recommendedLevel;
    const systemInstruction = buildLiveRoleplaySystemInstruction(
      scenario,
      level,
    );

    const session = await this.prisma.$transaction(async (tx) => {
      const created = await tx.voiceConversationSession.create({
        data: {
          userId,
          topic: scenario.topic,
          scenarioCode: scenario.code,
          scenarioTitleVi: scenario.titleVi,
          aiRoleVi: scenario.aiRoleVi,
          level,
          status: ConversationSessionStatus.ACTIVE,
        },
      });

      await tx.voiceConversationMessage.create({
        data: {
          sessionId: created.id,
          role: MessageRole.ASSISTANT,
          transcript: scenario.openingGreetingEn,
          durationSeconds: 0,
        },
      });

      return tx.voiceConversationSession.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    // Mở sẵn kết nối WebSocket hai chiều tới Gemini Live API (nếu mạng chập chờn vẫn giữ phiên để tự kết nối khi gửi lượt nói)
    try {
      await this.geminiLive.openSession({
        sessionId: session.id,
        systemInstruction,
        history: [
          {
            role: 'ASSISTANT',
            transcript: scenario.openingGreetingEn,
          },
        ],
      });
    } catch (err) {
      const safeErrMsg = (
        err instanceof Error ? err.message : 'connection error'
      ).replace(/key=[^&\s]+/gi, 'key=[REDACTED]');
      this.logger.warn(
        `Initial Gemini Live socket warm-up deferred for session ${session.id}: ${safeErrMsg}`,
      );
    }

    const quota = await this.dailyQuota.getQuotaStatus(userId);

    return {
      session,
      scenario,
      quota,
    };
  }

  /**
   * CONV-03: Nhận lời nói người học, chuẩn hóa 16 kHz PCM, truyền qua Gemini Live API và trả giọng nói AI + transcript.
   * Phân biệt hoàn toàn với Pronunciation Training (KHÔNG gọi Azure và KHÔNG chấm điểm phát âm).
   */
  async processVoiceTurn(params: {
    userId: string;
    sessionId: string;
    audioBuffer: Buffer;
  }) {
    const session = await this.prisma.voiceConversationSession.findUnique({
      where: { id: params.sessionId },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại.');
    }
    if (session.userId !== params.userId) {
      throw new ForbiddenException(
        'Bạn không có quyền thao tác trên phiên hội thoại của tài khoản khác.',
      );
    }
    if (session.status !== ConversationSessionStatus.ACTIVE) {
      throw new BadRequestException(
        'Phiên hội thoại này đã kết thúc. Vui lòng khởi tạo phiên mới.',
      );
    }

    this.geminiLive.assertConfigured();

    // Chuẩn hóa audio trình duyệt (WebM/MP4/WAV) sang WAV PCM 16 kHz Mono <= 30s và tự xóa file tạm
    const normalized = await this.audioNormalizer.normalizeToAzureWav(
      params.audioBuffer,
    );
    const pcm16kBuffer =
      normalized.pcmBuffer ?? normalized.wavBuffer.subarray(44);

    // Kiểm tra và trừ 1 lượt hạn mức AI trong ngày ở Backend
    const consumedQuota = await this.dailyQuota.consumeGeminiQuotaOrThrow(
      params.userId,
    );
    const consumedUsageDate = consumedQuota.usageDate;

    const scenario =
      findScenarioByCode(session.scenarioCode) ?? CONVERSATION_SCENARIOS[0];
    const systemInstruction = buildLiveRoleplaySystemInstruction(
      scenario,
      session.level,
    );

    const recentMessagesAsc = [...session.messages].reverse();

    let liveTurn;
    try {
      liveTurn = await this.geminiLive.sendAudioTurn({
        sessionId: session.id,
        systemInstruction,
        pcm16kBuffer,
        history: recentMessagesAsc.map((m) => ({
          role: m.role,
          transcript: m.transcript,
        })),
      });
    } catch (err) {
      await this.dailyQuota
        .refundGeminiQuota(params.userId, consumedUsageDate)
        .catch(() => {});
      throw err;
    }

    const userTranscript =
      liveTurn.userTranscript || '(Không nghe rõ câu nói — đã gửi âm thanh)';
    const assistantTranscript = liveTurn.assistantTranscript;

    let saved;
    try {
      saved = await this.prisma.$transaction(async (tx) => {
        const userMsg = await tx.voiceConversationMessage.create({
          data: {
            sessionId: session.id,
            role: MessageRole.USER,
            transcript: userTranscript,
            durationSeconds: normalized.durationSeconds,
          },
        });

        const aiDurationSec = Number(
          (
            Math.max(0, liveTurn.assistantWavBuffer.length - 44) /
            (24000 * 2)
          ).toFixed(1),
        );

        const assistantMsg = await tx.voiceConversationMessage.create({
          data: {
            sessionId: session.id,
            role: MessageRole.ASSISTANT,
            transcript: assistantTranscript,
            durationSeconds: aiDurationSec,
          },
        });

        const updatedSession = await tx.voiceConversationSession.update({
          where: { id: session.id },
          data: {
            turnCount: { increment: 1 },
            totalDurationSeconds: {
              increment: Number(
                (normalized.durationSeconds + aiDurationSec).toFixed(1),
              ),
            },
          },
        });

        return { userMsg, assistantMsg, updatedSession };
      });
    } catch (dbErr) {
      await this.dailyQuota
        .refundGeminiQuota(params.userId, consumedUsageDate)
        .catch(() => {});
      throw dbErr;
    }

    const quota = await this.dailyQuota.getQuotaStatus(params.userId);
    const assistantAudioDataUrl =
      liveTurn.assistantWavBuffer.length > 44
        ? `data:audio/wav;base64,${liveTurn.assistantWavBuffer.toString('base64')}`
        : null;

    return {
      userMessage: saved.userMsg,
      assistantMessage: saved.assistantMsg,
      assistantAudioDataUrl,
      latencyMs: liveTurn.latencyMs,
      turnCount: saved.updatedSession.turnCount,
      quota,
    };
  }

  /**
   * CONV-04: Gợi ý cách diễn đạt tự nhiên hơn cho một lượt nói của người học.
   */
  async suggestExpression(
    userId: string,
    sessionId: string,
    dto: SuggestExpressionDto,
  ) {
    const session = await this.prisma.voiceConversationSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại.');
    }
    if (session.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền truy cập phiên hội thoại của tài khoản khác.',
      );
    }

    const msgIndex = session.messages.findIndex((m) => m.id === dto.messageId);
    if (msgIndex === -1) {
      throw new NotFoundException(
        'Không tìm thấy lượt nói yêu cầu trong phiên hội thoại này.',
      );
    }

    const targetMsg = session.messages[msgIndex];
    if (targetMsg.role !== MessageRole.USER) {
      throw new BadRequestException(
        'Chỉ có thể yêu cầu gợi ý diễn đạt cho lượt nói của người học.',
      );
    }

    if (targetMsg.suggestionJson) {
      const quota = await this.dailyQuota.getQuotaStatus(userId);
      return {
        messageId: targetMsg.id,
        suggestion:
          targetMsg.suggestionJson as unknown as ExpressionSuggestionResult,
        cached: true,
        quota,
      };
    }

    if (this.suggestingMessageIds.has(targetMsg.id)) {
      throw new ConflictException(
        'Hệ thống đang tạo gợi ý diễn đạt cho lượt nói này. Vui lòng chờ giây lát.',
      );
    }

    this.suggestingMessageIds.add(targetMsg.id);
    try {
      this.aiTutorService.assertConfigured();
      const consumedQuota =
        await this.dailyQuota.consumeGeminiQuotaOrThrow(userId);
      const consumedUsageDate = consumedQuota.usageDate;

      const prevAiMsg = [...session.messages.slice(0, msgIndex)]
        .reverse()
        .find((m) => m.role === MessageRole.ASSISTANT);

      let suggestion: ExpressionSuggestionResult;
      try {
        suggestion = await this.aiTutorService.suggestNaturalExpression({
          scenarioTitleVi: session.scenarioTitleVi,
          aiRoleVi: session.aiRoleVi,
          learnerLevel: session.level,
          previousAiLine: prevAiMsg?.transcript,
          learnerUtterance: targetMsg.transcript,
        });
      } catch (err) {
        await this.dailyQuota
          .refundGeminiQuota(userId, consumedUsageDate)
          .catch(() => {});
        throw err;
      }

      try {
        await this.prisma.voiceConversationMessage.update({
          where: { id: targetMsg.id },
          data: {
            suggestionJson: suggestion as unknown as Prisma.InputJsonValue,
          },
        });
      } catch (dbErr) {
        await this.dailyQuota
          .refundGeminiQuota(userId, consumedUsageDate)
          .catch(() => {});
        throw dbErr;
      }

      const quota = await this.dailyQuota.getQuotaStatus(userId);

      return {
        messageId: targetMsg.id,
        suggestion,
        cached: false,
        quota,
      };
    } finally {
      this.suggestingMessageIds.delete(targetMsg.id);
    }
  }

  /**
   * CONV-05 & PROG-01: Kết thúc phiên hội thoại, đóng kết nối Gemini Live và lưu lịch sử + hoạt động học tập.
   */
  async endSession(userId: string, sessionId: string) {
    const session = await this.prisma.voiceConversationSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại.');
    }
    if (session.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền kết thúc phiên hội thoại của tài khoản khác.',
      );
    }

    this.geminiLive.closeSession(sessionId);

    if (session.status === ConversationSessionStatus.ENDED) {
      return { session };
    }

    const userTurns = session.messages.filter(
      (m) => m.role === MessageRole.USER,
    ).length;
    const summaryVi =
      userTurns > 0
        ? `Đã hoàn thành ${userTurns} lượt trao đổi giọng nói trong tình huống "${session.scenarioTitleVi}".`
        : `Phiên hội thoại "${session.scenarioTitleVi}" đã kết thúc (chưa có lượt nói của học viên).`;

    const updated = await this.prisma.$transaction(async (tx) => {
      // Chốt trạng thái ENDED một cách nguyên tử để tránh race condition tạo trùng LearningActivity
      const transitioned = await tx.voiceConversationSession.updateMany({
        where: {
          id: sessionId,
          status: ConversationSessionStatus.ACTIVE,
        },
        data: {
          status: ConversationSessionStatus.ENDED,
          endedAt: new Date(),
          summaryVi,
        },
      });

      const endedSession = await tx.voiceConversationSession.findUniqueOrThrow({
        where: { id: sessionId },
        include: {
          messages: { orderBy: { createdAt: 'asc' } },
        },
      });

      if (transitioned.count === 1 && userTurns > 0) {
        await tx.learningActivity.create({
          data: {
            userId,
            moduleType: LearningModuleType.VOICE_CONVERSATION,
            referenceId: endedSession.id,
            durationSeconds: endedSession.totalDurationSeconds,
            metadata: {
              topic: endedSession.topic,
              scenarioCode: endedSession.scenarioCode,
              scenarioTitleVi: endedSession.scenarioTitleVi,
              turnCount: endedSession.turnCount,
            } as Prisma.InputJsonValue,
          },
        });
      }

      return endedSession;
    });

    return { session: updated };
  }

  /**
   * CONV-06: Danh sách lịch sử các phiên hội thoại của tài khoản hiện tại.
   */
  async listSessions(userId: string) {
    const [items, quota] = await Promise.all([
      this.prisma.voiceConversationSession.findMany({
        where: { userId },
        orderBy: { startedAt: 'desc' },
        take: 30,
        include: {
          _count: { select: { messages: true } },
        },
      }),
      this.dailyQuota.getQuotaStatus(userId),
    ]);

    return {
      items: items.map((s) => ({
        id: s.id,
        topic: s.topic,
        scenarioCode: s.scenarioCode,
        scenarioTitleVi: s.scenarioTitleVi,
        aiRoleVi: s.aiRoleVi,
        level: s.level,
        status: s.status,
        turnCount: s.turnCount,
        totalDurationSeconds: s.totalDurationSeconds,
        summaryVi: s.summaryVi,
        messageCount: s._count.messages,
        startedAt: s.startedAt,
        endedAt: s.endedAt,
      })),
      quota,
    };
  }

  /**
   * CONV-06: Xem lại chi tiết transcript và các gợi ý diễn đạt của một phiên hội thoại.
   */
  async getSessionDetail(userId: string, sessionId: string) {
    const session = await this.prisma.voiceConversationSession.findUnique({
      where: { id: sessionId },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại.');
    }
    if (session.userId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền xem lịch sử hội thoại của tài khoản khác.',
      );
    }

    return {
      session,
      scenario: findScenarioByCode(session.scenarioCode) ?? null,
    };
  }
}

import { BadGatewayException, ForbiddenException } from '@nestjs/common';
import {
  ConversationSessionStatus,
  ConversationTopic,
  EnglishLevel,
  MessageRole,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AiTutorService } from '../ai-tutor/ai-tutor.service';
import { AudioNormalizerService } from '../pronunciation/audio-normalizer.service';
import { DailyQuotaService } from '../pronunciation/daily-quota.service';
import {
  extractSampleRateFromMime,
  type IGeminiLiveProvider,
  wrapPcm16ToWav,
} from './providers/gemini-live.provider';
import { VoiceConversationService } from './voice-conversation.service';

describe('VoiceConversationService & GeminiLive PCM/WAV helpers', () => {
  let service: VoiceConversationService;
  let prisma: {
    user: { findUnique: jest.Mock };
    voiceConversationSession: {
      create: jest.Mock;
      findUnique: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    voiceConversationMessage: {
      create: jest.Mock;
      update: jest.Mock;
    };
    learningActivity: { create: jest.Mock };
    $transaction: jest.Mock;
  };
  let audioNormalizer: { normalizeToAzureWav: jest.Mock };
  let dailyQuota: {
    getQuotaStatus: jest.Mock;
    consumeGeminiQuotaOrThrow: jest.Mock;
    refundGeminiQuota: jest.Mock;
  };
  let aiTutor: {
    assertConfigured: jest.Mock;
    suggestNaturalExpression: jest.Mock;
  };
  let geminiLive: jest.Mocked<IGeminiLiveProvider>;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ englishLevel: EnglishLevel.ELEMENTARY }),
      },
      voiceConversationSession: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      voiceConversationMessage: {
        create: jest.fn(),
        update: jest.fn(),
      },
      learningActivity: { create: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      ),
    };

    audioNormalizer = {
      normalizeToAzureWav: jest.fn().mockResolvedValue({
        wavBuffer: wrapPcm16ToWav(Buffer.alloc(3200), 16000),
        durationSeconds: 1.5,
      }),
    };

    dailyQuota = {
      getQuotaStatus: jest.fn().mockResolvedValue({
        usageDate: '2026-12-29',
        pronunciationUsed: 0,
        pronunciationLimit: 20,
        pronunciationRemaining: 20,
        geminiUsed: 1,
        geminiLimit: 30,
        geminiRemaining: 29,
      }),
      consumeGeminiQuotaOrThrow: jest
        .fn()
        .mockResolvedValue({ usageDate: '2026-12-29' }),
      refundGeminiQuota: jest.fn().mockResolvedValue(undefined),
    };

    aiTutor = {
      assertConfigured: jest.fn(),
      suggestNaturalExpression: jest.fn().mockResolvedValue({
        naturalExpressionEn: 'Could I have a medium iced latte, please?',
        explanationVi: 'Thêm Could I have ... please giúp câu lịch sự hơn.',
        alternativesEn: ['Can I get a medium iced latte?'],
      }),
    };

    geminiLive = {
      assertConfigured: jest.fn(),
      openSession: jest.fn().mockResolvedValue(undefined),
      sendAudioTurn: jest.fn(),
      closeSession: jest.fn(),
    };

    service = new VoiceConversationService(
      prisma as unknown as PrismaService,
      audioNormalizer as unknown as AudioNormalizerService,
      dailyQuota as unknown as DailyQuotaService,
      aiTutor as unknown as AiTutorService,
      geminiLive,
    );
  });

  it('builds a valid 44-byte RIFF/WAVE header for 24 kHz PCM16 audio', () => {
    const pcm = Buffer.alloc(4800, 1);
    const wav = wrapPcm16ToWav(pcm, 24000);
    expect(wav.length).toBe(44 + 4800);
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.toString('ascii', 8, 12)).toBe('WAVE');
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(extractSampleRateFromMime('audio/pcm;rate=24000')).toBe(24000);
    expect(extractSampleRateFromMime(undefined)).toBe(24000);
  });

  it('blocks access to another user conversation session with 403 Forbidden (ERR-02)', async () => {
    prisma.voiceConversationSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: 'owner-user',
      status: ConversationSessionStatus.ACTIVE,
      messages: [],
    });

    await expect(
      service.getSessionDetail('intruder-user', 'sess-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refunds daily Gemini quota if Gemini Live API fails mid-turn', async () => {
    prisma.voiceConversationSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: 'user-1',
      topic: ConversationTopic.DAILY_LIFE,
      scenarioCode: 'SCEN-DAILY-COFFEE',
      scenarioTitleVi: 'Gọi đồ uống',
      aiRoleVi: 'Barista',
      level: EnglishLevel.BEGINNER,
      status: ConversationSessionStatus.ACTIVE,
      messages: [],
    });
    geminiLive.sendAudioTurn.mockRejectedValue(
      new BadGatewayException('Live socket dropped'),
    );

    await expect(
      service.processVoiceTurn({
        userId: 'user-1',
        sessionId: 'sess-1',
        audioBuffer: Buffer.alloc(1000),
      }),
    ).rejects.toThrow(BadGatewayException);

    expect(dailyQuota.refundGeminiQuota).toHaveBeenCalledWith(
      'user-1',
      '2026-12-29',
    );
  });

  it('closes live socket and records VOICE_CONVERSATION LearningActivity when ending session with user turns', async () => {
    prisma.voiceConversationSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: 'user-1',
      topic: ConversationTopic.DAILY_LIFE,
      scenarioCode: 'SCEN-DAILY-COFFEE',
      scenarioTitleVi: 'Gọi đồ uống',
      status: ConversationSessionStatus.ACTIVE,
      messages: [
        { id: 'm1', role: MessageRole.ASSISTANT, transcript: 'Hi!' },
        { id: 'm2', role: MessageRole.USER, transcript: 'One coffee please.' },
      ],
    });
    prisma.voiceConversationSession.updateMany.mockResolvedValue({ count: 1 });
    prisma.voiceConversationSession.findUniqueOrThrow.mockResolvedValue({
      id: 'sess-1',
      topic: ConversationTopic.DAILY_LIFE,
      scenarioCode: 'SCEN-DAILY-COFFEE',
      scenarioTitleVi: 'Gọi đồ uống',
      status: ConversationSessionStatus.ENDED,
      turnCount: 1,
      totalDurationSeconds: 5.2,
      messages: [],
    });

    const res = await service.endSession('user-1', 'sess-1');
    expect(geminiLive.closeSession).toHaveBeenCalledWith('sess-1');
    expect(prisma.learningActivity.create).toHaveBeenCalledTimes(1);
    expect(res.session.status).toBe(ConversationSessionStatus.ENDED);
  });

  it('does not create duplicate LearningActivity if concurrent endSession already ended the session', async () => {
    prisma.voiceConversationSession.findUnique.mockResolvedValue({
      id: 'sess-1',
      userId: 'user-1',
      topic: ConversationTopic.DAILY_LIFE,
      scenarioCode: 'SCEN-DAILY-COFFEE',
      scenarioTitleVi: 'Gọi đồ uống',
      status: ConversationSessionStatus.ACTIVE,
      messages: [
        { id: 'm1', role: MessageRole.USER, transcript: 'Hello' },
      ],
    });
    prisma.voiceConversationSession.updateMany.mockResolvedValue({ count: 0 });
    prisma.voiceConversationSession.findUniqueOrThrow.mockResolvedValue({
      id: 'sess-1',
      status: ConversationSessionStatus.ENDED,
      messages: [],
    });

    await service.endSession('user-1', 'sess-1');
    expect(prisma.learningActivity.create).not.toHaveBeenCalled();
  });
});

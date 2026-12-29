import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { AiExplanationStatus, EnglishLevel, SentenceTopic } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { LearningHistoryService } from './learning-history.service';

describe('LearningHistoryService', () => {
  let service: LearningHistoryService;
  let prisma: {
    pronunciationAttempt: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      pronunciationAttempt: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    service = new LearningHistoryService(prisma as unknown as PrismaService);
  });

  it('blocks user from viewing another account history detail (ERR-02)', async () => {
    prisma.pronunciationAttempt.findUnique.mockResolvedValue({
      id: 'att-1',
      userId: 'owner-user',
    });

    await expect(
      service.getPronunciationHistoryDetail('att-1', 'other-user'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('throws NotFoundException when history record does not exist', async () => {
    prisma.pronunciationAttempt.findUnique.mockResolvedValue(null);

    await expect(
      service.getPronunciationHistoryDetail('missing-id', 'user-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('returns detail and same-sentence comparison for owner', async () => {
    prisma.pronunciationAttempt.findUnique.mockResolvedValue({
      id: 'att-2',
      userId: 'user-1',
      sentenceId: 'sent-1',
      recognizedText: 'Nice to meet you.',
      accuracyScore: 90,
      fluencyScore: 92,
      completenessScore: 100,
      pronunciationScore: 93,
      durationSeconds: 2.4,
      wordAssessments: [],
      aiExplanationStatus: AiExplanationStatus.COMPLETED,
      aiExplanationVi: 'Tốt!',
      aiExplainedAt: new Date(),
      aiErrorMessage: null,
      processingTimeMs: 400,
      createdAt: new Date(),
      sentence: {
        id: 'sent-1',
        code: 'SENT-001',
        content: 'Nice to meet you this morning.',
        phoneticIpa: '/naɪs/',
        vietnameseMeaning: 'Rất vui',
        topic: SentenceTopic.DAILY_LIFE,
        level: EnglishLevel.BEGINNER,
      },
    });
    prisma.pronunciationAttempt.findMany.mockResolvedValue([
      { id: 'att-2', pronunciationScore: 93 },
      { id: 'att-1', pronunciationScore: 78 },
    ]);

    const res = await service.getPronunciationHistoryDetail('att-2', 'user-1');
    expect(res.attempt.id).toBe('att-2');
    expect(res.sameSentenceComparison).toHaveLength(2);
  });
});

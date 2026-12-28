import { NotFoundException } from '@nestjs/common';
import { EnglishLevel, SentenceTopic } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SampleSentencesService } from './sample-sentences.service';

describe('SampleSentencesService', () => {
  let service: SampleSentencesService;
  let prisma: {
    sampleSentence: {
      findMany: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
      findFirst: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  const sampleItem = {
    id: 'sent-id-1',
    code: 'SENT-001',
    content: 'Nice to meet you this morning.',
    phoneticIpa: '/naɪs tə miːt juː ðɪs ˈmɔːrnɪŋ/',
    vietnameseMeaning: 'Rất vui được gặp bạn sáng nay.',
    pronunciationTip: 'Chú ý bật rõ âm cuối /s/.',
    focusSounds: '/s/, /ð/',
    topic: SentenceTopic.DAILY_LIFE,
    level: EnglishLevel.BEGINNER,
    audioUrl: '/audio/sentences/SENT-001.wav',
    sortOrder: 1,
  };

  beforeEach(() => {
    prisma = {
      sampleSentence: {
        findMany: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
        findFirst: jest.fn(),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    service = new SampleSentencesService(prisma as unknown as PrismaService);
  });

  it('filters active sentences by topic, level and keyword with pagination', async () => {
    prisma.sampleSentence.findMany.mockResolvedValue([sampleItem]);
    prisma.sampleSentence.count.mockResolvedValue(1);

    const res = await service.findAll({
      topic: SentenceTopic.DAILY_LIFE,
      level: EnglishLevel.BEGINNER,
      search: '  morning  ',
      page: 1,
      limit: 10,
    });

    expect(res.items).toHaveLength(1);
    expect(res.meta).toEqual({
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
    expect(prisma.sampleSentence.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          topic: SentenceTopic.DAILY_LIFE,
          level: EnglishLevel.BEGINNER,
        }),
        skip: 0,
        take: 10,
      }),
    );
  });

  it('returns summary grouped by topic and level', async () => {
    prisma.sampleSentence.count.mockResolvedValue(60);
    prisma.sampleSentence.groupBy
      .mockResolvedValueOnce([
        { topic: SentenceTopic.DAILY_LIFE, _count: { _all: 12 } },
      ])
      .mockResolvedValueOnce([
        { level: EnglishLevel.BEGINNER, _count: { _all: 15 } },
      ]);

    const summary = await service.getSummary();

    expect(summary.totalActive).toBe(60);
    expect(summary.byTopic.DAILY_LIFE).toBe(12);
    expect(summary.byLevel.BEGINNER).toBe(15);
  });

  it('returns a single sentence when active', async () => {
    prisma.sampleSentence.findFirst.mockResolvedValue(sampleItem);
    const res = await service.findOneById('sent-id-1');
    expect(res.code).toBe('SENT-001');
  });

  it('throws NotFoundException when sentence does not exist', async () => {
    prisma.sampleSentence.findFirst.mockResolvedValue(null);
    await expect(service.findOneById('non-existent')).rejects.toThrow(
      NotFoundException,
    );
  });
});

import { PrismaService } from '../../prisma/prisma.service';
import { DailyQuotaService } from '../pronunciation/daily-quota.service';
import { DashboardService } from './dashboard.service';
import { DashboardProgressPeriod } from './dto/query-progress.dto';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: {
    pronunciationAttempt: {
      aggregate: jest.Mock;
      count: jest.Mock;
      groupBy: jest.Mock;
      findMany: jest.Mock;
    };
    sampleSentence: {
      count: jest.Mock;
    };
    vocabularyWord: {
      count: jest.Mock;
    };
    userWordProgress: {
      findMany: jest.Mock;
    };
    vocabularyQuizAttempt: {
      aggregate: jest.Mock;
    };
    grammarLesson: {
      count: jest.Mock;
    };
    userGrammarProgress: {
      findMany: jest.Mock;
    };
    grammarExerciseAttempt: {
      aggregate: jest.Mock;
    };
    voiceConversationSession: {
      aggregate: jest.Mock;
      count: jest.Mock;
    };
  };
  let dailyQuota: {
    getQuotaStatus: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      pronunciationAttempt: {
        aggregate: jest.fn(),
        count: jest.fn(),
        groupBy: jest.fn(),
        findMany: jest.fn(),
      },
      sampleSentence: {
        count: jest.fn(),
      },
      vocabularyWord: {
        count: jest.fn().mockResolvedValue(64),
      },
      userWordProgress: {
        findMany: jest.fn().mockResolvedValue([
          {
            isFavorite: true,
            memoryStatus: 'MASTERED',
            srsLevel: 5,
            nextReviewAt: new Date(Date.now() + 86400000),
            needsReview: false,
          },
          {
            isFavorite: false,
            memoryStatus: 'LEARNING',
            srsLevel: 1,
            nextReviewAt: new Date(Date.now() - 60000),
            needsReview: true,
          },
        ]),
      },
      vocabularyQuizAttempt: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 1 },
          _avg: { scorePercent: 87.5 },
        }),
      },
      grammarLesson: {
        count: jest.fn().mockResolvedValue(12),
      },
      userGrammarProgress: {
        findMany: jest.fn().mockResolvedValue([
          { masteryStatus: 'MASTERED' },
          { masteryStatus: 'NEEDS_REVIEW' },
        ]),
      },
      grammarExerciseAttempt: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 2 },
          _avg: { scorePercent: 75 },
        }),
      },
      voiceConversationSession: {
        aggregate: jest.fn().mockResolvedValue({
          _count: { _all: 3 },
          _sum: { turnCount: 9, totalDurationSeconds: 124.5 },
        }),
        count: jest.fn().mockResolvedValue(2),
      },
    };
    dailyQuota = {
      getQuotaStatus: jest.fn().mockResolvedValue({
        usageDate: '2026-12-29',
        pronunciationUsed: 2,
        pronunciationLimit: 20,
        pronunciationRemaining: 18,
        geminiUsed: 1,
        geminiLimit: 30,
        geminiRemaining: 29,
      }),
    };

    service = new DashboardService(
      prisma as unknown as PrismaService,
      dailyQuota as unknown as DailyQuotaService,
    );
  });

  it('calculates consecutive streak days correctly in Vietnam timezone', () => {
    const fixedNow = new Date('2026-12-29T10:00:00+07:00');
    expect(
      service.calculateStreakDays(
        ['2026-12-29', '2026-12-28', '2026-12-27', '2026-12-25'],
        fixedNow,
      ),
    ).toBe(3);

    // Still preserves streak if practiced yesterday
    expect(
      service.calculateStreakDays(['2026-12-28', '2026-12-27'], fixedNow),
    ).toBe(2);

    // Resets to 0 if last practice was 2 days ago
    expect(service.calculateStreakDays(['2026-12-27'], fixedNow)).toBe(0);
  });

  it('returns exact overview metrics computed from DB aggregates', async () => {
    prisma.pronunciationAttempt.aggregate.mockResolvedValue({
      _count: { _all: 3 },
      _avg: {
        pronunciationScore: 84.333,
        accuracyScore: 82.0,
        fluencyScore: 86.5,
        completenessScore: 95.0,
      },
      _max: { pronunciationScore: 91.2 },
    });
    prisma.pronunciationAttempt.count.mockResolvedValue(2);
    prisma.pronunciationAttempt.groupBy.mockResolvedValue([
      { sentenceId: 's1' },
      { sentenceId: 's2' },
    ]);
    prisma.sampleSentence.count.mockResolvedValue(60);
    prisma.pronunciationAttempt.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ createdAt: new Date() }]);

    const overview = await service.getOverview('user-1');

    expect(overview.pronunciation.totalAttempts).toBe(3);
    expect(overview.pronunciation.attemptsToday).toBe(2);
    expect(overview.pronunciation.uniqueSentencesPracticed).toBe(2);
    expect(overview.pronunciation.totalActiveSentences).toBe(60);
    expect(overview.pronunciation.bestPronunciationScore).toBe(91.2);
    expect(overview.pronunciation.averageScores).toEqual({
      pronunciation: 84.3,
      accuracy: 82,
      fluency: 86.5,
      completeness: 95,
    });
    expect(overview.voiceConversation).toEqual({
      totalSessions: 3,
      completedSessions: 2,
      totalTurns: 9,
      totalDurationSeconds: 124.5,
    });
  });

  it('groups daily progress buckets and computes upward trend accurately', async () => {
    const now = new Date();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

    prisma.pronunciationAttempt.findMany.mockResolvedValue([
      {
        pronunciationScore: 70,
        accuracyScore: 68,
        fluencyScore: 72,
        completenessScore: 80,
        createdAt: twoDaysAgo,
      },
      {
        pronunciationScore: 88,
        accuracyScore: 86,
        fluencyScore: 90,
        completenessScore: 100,
        createdAt: now,
      },
    ]);

    const res = await service.getProgress('user-1', DashboardProgressPeriod.DAY);
    expect(res.buckets).toHaveLength(7);
    expect(res.totalAttemptsInPeriod).toBe(2);
    expect(res.avgPronunciationInPeriod).toBe(79);
    expect(res.trend).toEqual({ delta: 18, direction: 'up' });
  });
});

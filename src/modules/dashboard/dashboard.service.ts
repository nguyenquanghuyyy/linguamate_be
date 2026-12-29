import { Injectable } from '@nestjs/common';
import {
  ConversationSessionStatus,
  GrammarMasteryStatus,
  VocabularyMemoryStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { DailyQuotaService } from '../pronunciation/daily-quota.service';
import { isWordDueForReview } from '../vocabulary/srs.util';
import { DashboardProgressPeriod } from './dto/query-progress.dto';

export interface ProgressBucket {
  key: string;
  label: string;
  attemptCount: number;
  avgPronunciation: number | null;
  avgAccuracy: number | null;
  avgFluency: number | null;
  avgCompleteness: number | null;
}

const VN_TZ = 'Asia/Ho_Chi_Minh';
const DAY_MS = 24 * 60 * 60 * 1000;

function round1(value: number): number {
  return Number(value.toFixed(1));
}

function toVietnamDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatDayMonth(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  return `${day}/${month}`;
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00+07:00`);
  return toVietnamDateKey(new Date(base.getTime() + deltaDays * DAY_MS));
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dailyQuota: DailyQuotaService,
  ) {}

  /**
   * Tính chuỗi ngày luyện liên tiếp (streak) theo múi giờ Việt Nam từ danh sách ngày thật trong DB.
   */
  calculateStreakDays(uniqueDateKeysDesc: string[], now = new Date()): number {
    if (uniqueDateKeysDesc.length === 0) return 0;

    const dateSet = new Set(uniqueDateKeysDesc);
    const todayKey = toVietnamDateKey(now);
    const yesterdayKey = addDaysToDateKey(todayKey, -1);

    let cursor: string | null = null;
    if (dateSet.has(todayKey)) {
      cursor = todayKey;
    } else if (dateSet.has(yesterdayKey)) {
      cursor = yesterdayKey;
    } else {
      return 0;
    }

    let streak = 0;
    while (cursor && dateSet.has(cursor)) {
      streak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    }
    return streak;
  }

  /**
   * DASH-01: Tổng quan học tập (MVP Đợt 1 – chỉ hiển thị số liệu thật của Luyện phát âm).
   */
  async getOverview(userId: string) {
    const todayKey = toVietnamDateKey(new Date());
    const todayStart = new Date(`${todayKey}T00:00:00+07:00`);

    const [
      agg,
      attemptsToday,
      uniqueSentenceGroups,
      totalActiveSentences,
      recentAttempts,
      allAttemptDates,
      quota,
      totalVocabularyWords,
      userWordProgresses,
      vocabQuizAgg,
      totalGrammarLessons,
      userGrammarProgresses,
      grammarAttemptAgg,
      conversationAgg,
      completedConversations,
    ] = await Promise.all([
      this.prisma.pronunciationAttempt.aggregate({
        where: { userId },
        _count: { _all: true },
        _avg: {
          pronunciationScore: true,
          accuracyScore: true,
          fluencyScore: true,
          completenessScore: true,
        },
        _max: {
          pronunciationScore: true,
        },
      }),
      this.prisma.pronunciationAttempt.count({
        where: {
          userId,
          createdAt: { gte: todayStart },
        },
      }),
      this.prisma.pronunciationAttempt.groupBy({
        by: ['sentenceId'],
        where: { userId },
      }),
      this.prisma.sampleSentence.count({ where: { isActive: true } }),
      this.prisma.pronunciationAttempt.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          sentenceId: true,
          pronunciationScore: true,
          accuracyScore: true,
          fluencyScore: true,
          completenessScore: true,
          aiExplanationStatus: true,
          createdAt: true,
          sentence: {
            select: {
              code: true,
              content: true,
              topic: true,
              level: true,
            },
          },
        },
      }),
      this.prisma.pronunciationAttempt.findMany({
        where: { userId },
        select: { createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.dailyQuota.getQuotaStatus(userId),
      this.prisma.vocabularyWord.count({
        where: {
          isActive: true,
          topic: { isActive: true, category: { isActive: true } },
        },
      }),
      this.prisma.userWordProgress.findMany({
        where: {
          userId,
          word: {
            isActive: true,
            topic: { isActive: true, category: { isActive: true } },
          },
        },
        select: {
          isFavorite: true,
          memoryStatus: true,
          srsLevel: true,
          nextReviewAt: true,
          needsReview: true,
        },
      }),
      this.prisma.vocabularyQuizAttempt.aggregate({
        where: { userId },
        _count: { _all: true },
        _avg: { scorePercent: true },
      }),
      this.prisma.grammarLesson.count({
        where: { isActive: true, group: { isActive: true } },
      }),
      this.prisma.userGrammarProgress.findMany({
        where: {
          userId,
          lesson: { isActive: true, group: { isActive: true } },
        },
        select: {
          masteryStatus: true,
        },
      }),
      this.prisma.grammarExerciseAttempt.aggregate({
        where: { userId },
        _count: { _all: true },
        _avg: { scorePercent: true },
      }),
      this.prisma.voiceConversationSession.aggregate({
        where: { userId },
        _count: { _all: true },
        _sum: {
          turnCount: true,
          totalDurationSeconds: true,
        },
      }),
      this.prisma.voiceConversationSession.count({
        where: { userId, status: ConversationSessionStatus.ENDED },
      }),
    ]);

    const now = new Date();
    const masteredWords = userWordProgresses.filter(
      (p) => p.memoryStatus === VocabularyMemoryStatus.MASTERED,
    ).length;
    const learningWords = userWordProgresses.filter(
      (p) => p.memoryStatus === VocabularyMemoryStatus.LEARNING,
    ).length;
    const needsReviewCount = userWordProgresses.filter(
      (p) => isWordDueForReview(p.srsLevel, p.nextReviewAt, now) || p.needsReview,
    ).length;
    const favoriteCount = userWordProgresses.filter((p) => p.isFavorite).length;
    const quizCount = vocabQuizAgg._count._all;
    const avgQuizScore =
      quizCount > 0 ? round1(vocabQuizAgg._avg.scorePercent ?? 0) : null;

    const masteredLessons = userGrammarProgresses.filter(
      (g) => g.masteryStatus === GrammarMasteryStatus.MASTERED,
    ).length;
    const inProgressLessons = userGrammarProgresses.filter(
      (g) => g.masteryStatus === GrammarMasteryStatus.IN_PROGRESS,
    ).length;
    const needsReviewLessons = userGrammarProgresses.filter(
      (g) => g.masteryStatus === GrammarMasteryStatus.NEEDS_REVIEW,
    ).length;
    const grammarAttemptCount = grammarAttemptAgg._count._all;
    const avgGrammarScore =
      grammarAttemptCount > 0
        ? round1(grammarAttemptAgg._avg.scorePercent ?? 0)
        : null;

    const totalAttempts = agg._count._all;
    const uniqueDateKeys = Array.from(
      new Set(allAttemptDates.map((r) => toVietnamDateKey(r.createdAt))),
    );
    const streakDays = this.calculateStreakDays(uniqueDateKeys);

    return {
      pronunciation: {
        totalAttempts,
        attemptsToday,
        uniqueSentencesPracticed: uniqueSentenceGroups.length,
        totalActiveSentences,
        streakDays,
        bestPronunciationScore:
          agg._max.pronunciationScore !== null
            ? round1(agg._max.pronunciationScore)
            : null,
        averageScores:
          totalAttempts > 0
            ? {
                pronunciation: round1(agg._avg.pronunciationScore ?? 0),
                accuracy: round1(agg._avg.accuracyScore ?? 0),
                fluency: round1(agg._avg.fluencyScore ?? 0),
                completeness: round1(agg._avg.completenessScore ?? 0),
              }
            : null,
      },
      vocabulary: {
        totalWords: totalVocabularyWords,
        masteredWords,
        learningWords,
        needsReviewCount,
        favoriteCount,
        quizCount,
        avgQuizScore,
      },
      grammar: {
        totalLessons: totalGrammarLessons,
        masteredLessons,
        inProgressLessons,
        needsReviewLessons,
        attemptCount: grammarAttemptCount,
        avgScorePercent: avgGrammarScore,
      },
      voiceConversation: {
        totalSessions: conversationAgg._count._all,
        completedSessions: completedConversations,
        totalTurns: conversationAgg._sum.turnCount ?? 0,
        totalDurationSeconds: round1(
          conversationAgg._sum.totalDurationSeconds ?? 0,
        ),
      },
      recentActivities: recentAttempts.map((item) => ({
        id: item.id,
        sentenceId: item.sentenceId,
        sentenceCode: item.sentence.code,
        sentenceContent: item.sentence.content,
        topic: item.sentence.topic,
        level: item.sentence.level,
        pronunciationScore: item.pronunciationScore,
        accuracyScore: item.accuracyScore,
        fluencyScore: item.fluencyScore,
        completenessScore: item.completenessScore,
        aiExplanationStatus: item.aiExplanationStatus,
        createdAt: item.createdAt,
      })),
      quota,
    };
  }

  /**
   * DASH-02: Thống kê tiến bộ theo ngày (7 ngày), tuần (8 tuần) hoặc tháng (6 tháng).
   */
  async getProgress(userId: string, period: DashboardProgressPeriod) {
    const now = new Date();
    const todayKey = toVietnamDateKey(now);

    // Tạo danh sách bucket theo khoảng thời gian lọc
    const bucketDefs: Array<{
      key: string;
      label: string;
      start: Date;
      end: Date;
    }> = [];

    if (period === DashboardProgressPeriod.DAY) {
      for (let i = 6; i >= 0; i -= 1) {
        const dKey = addDaysToDateKey(todayKey, -i);
        const nextKey = addDaysToDateKey(dKey, 1);
        bucketDefs.push({
          key: dKey,
          label: formatDayMonth(dKey),
          start: new Date(`${dKey}T00:00:00+07:00`),
          end: new Date(`${nextKey}T00:00:00+07:00`),
        });
      }
    } else if (period === DashboardProgressPeriod.WEEK) {
      for (let w = 7; w >= 0; w -= 1) {
        const endDayKey = addDaysToDateKey(todayKey, -w * 7);
        const startDayKey = addDaysToDateKey(endDayKey, -6);
        const exclusiveEndKey = addDaysToDateKey(endDayKey, 1);
        bucketDefs.push({
          key: `${startDayKey}_${endDayKey}`,
          label: `${formatDayMonth(startDayKey)}–${formatDayMonth(endDayKey)}`,
          start: new Date(`${startDayKey}T00:00:00+07:00`),
          end: new Date(`${exclusiveEndKey}T00:00:00+07:00`),
        });
      }
    } else {
      const [yearStr, monthStr] = todayKey.split('-');
      const baseYear = Number(yearStr);
      const baseMonthIndex = Number(monthStr) - 1; // 0..11

      for (let m = 5; m >= 0; m -= 1) {
        const d = new Date(Date.UTC(baseYear, baseMonthIndex - m, 1));
        const y = d.getUTCFullYear();
        const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
        const nextD = new Date(Date.UTC(y, d.getUTCMonth() + 1, 1));
        const ny = nextD.getUTCFullYear();
        const nmo = String(nextD.getUTCMonth() + 1).padStart(2, '0');

        bucketDefs.push({
          key: `${y}-${mo}`,
          label: `${mo}/${y}`,
          start: new Date(`${y}-${mo}-01T00:00:00+07:00`),
          end: new Date(`${ny}-${nmo}-01T00:00:00+07:00`),
        });
      }
    }

    const rangeStart = bucketDefs[0].start;
    const rangeEnd = bucketDefs[bucketDefs.length - 1].end;

    const attempts = await this.prisma.pronunciationAttempt.findMany({
      where: {
        userId,
        createdAt: {
          gte: rangeStart,
          lt: rangeEnd,
        },
      },
      select: {
        pronunciationScore: true,
        accuracyScore: true,
        fluencyScore: true,
        completenessScore: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const buckets: ProgressBucket[] = bucketDefs.map((def) => {
      const matching = attempts.filter(
        (a) => a.createdAt >= def.start && a.createdAt < def.end,
      );
      const count = matching.length;
      if (count === 0) {
        return {
          key: def.key,
          label: def.label,
          attemptCount: 0,
          avgPronunciation: null,
          avgAccuracy: null,
          avgFluency: null,
          avgCompleteness: null,
        };
      }

      const sum = matching.reduce(
        (acc, item) => ({
          pron: acc.pron + item.pronunciationScore,
          acc: acc.acc + item.accuracyScore,
          flu: acc.flu + item.fluencyScore,
          comp: acc.comp + item.completenessScore,
        }),
        { pron: 0, acc: 0, flu: 0, comp: 0 },
      );

      return {
        key: def.key,
        label: def.label,
        attemptCount: count,
        avgPronunciation: round1(sum.pron / count),
        avgAccuracy: round1(sum.acc / count),
        avgFluency: round1(sum.flu / count),
        avgCompleteness: round1(sum.comp / count),
      };
    });

    // Tính xu hướng tiến bộ giữa giai đoạn đầu và giai đoạn cuối có dữ liệu
    const nonEmpty = buckets.filter((b) => b.avgPronunciation !== null);
    let trend: {
      delta: number | null;
      direction: 'up' | 'down' | 'stable' | 'insufficient_data';
    } = {
      delta: null,
      direction: 'insufficient_data',
    };

    if (nonEmpty.length >= 2) {
      const firstScore = nonEmpty[0].avgPronunciation!;
      const latestScore = nonEmpty[nonEmpty.length - 1].avgPronunciation!;
      const delta = round1(latestScore - firstScore);
      const direction =
        delta > 1 ? 'up' : delta < -1 ? 'down' : ('stable' as const);
      trend = { delta, direction };
    }

    const totalAttemptsInPeriod = attempts.length;
    const avgPronunciationInPeriod =
      totalAttemptsInPeriod > 0
        ? round1(
            attempts.reduce((s, a) => s + a.pronunciationScore, 0) /
              totalAttemptsInPeriod,
          )
        : null;

    return {
      period,
      totalAttemptsInPeriod,
      avgPronunciationInPeriod,
      trend,
      buckets,
    };
  }
}

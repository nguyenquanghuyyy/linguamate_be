import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  GrammarMasteryStatus,
  LearningModuleType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SubmitGrammarLessonDto } from './dto/grammar.dto';

export function normalizeGrammarAnswer(raw: string): string {
  return raw
    .trim()
    .replace(/[’‘`]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.?!]+$/, '')
    .toLowerCase();
}

export function deriveGrammarMasteryStatus(
  scorePercent: number,
): GrammarMasteryStatus {
  if (scorePercent >= 80) return GrammarMasteryStatus.MASTERED;
  if (scorePercent >= 60) return GrammarMasteryStatus.IN_PROGRESS;
  return GrammarMasteryStatus.NEEDS_REVIEW;
}

@Injectable()
export class GrammarService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GRAM-01 & GRAM-05: Duyệt cây Nhóm ngữ pháp -> Bài học kèm trạng thái nắm vững cá nhân.
   */
  async getGroupsAndOverview(userId: string) {
    const [groups, progresses, attemptAgg] = await Promise.all([
      this.prisma.grammarGroup.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          code: true,
          nameEn: true,
          nameVi: true,
          descriptionVi: true,
          lessons: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              code: true,
              titleEn: true,
              titleVi: true,
              level: true,
              summaryVi: true,
              _count: {
                select: {
                  exercises: { where: { isActive: true } },
                },
              },
            },
          },
        },
      }),
      this.prisma.userGrammarProgress.findMany({
        where: { userId, lesson: { isActive: true, group: { isActive: true } } },
        select: {
          lessonId: true,
          masteryStatus: true,
          bestScorePercent: true,
          latestScorePercent: true,
          attemptsCount: true,
          lastPracticedAt: true,
        },
      }),
      this.prisma.grammarExerciseAttempt.aggregate({
        where: { userId },
        _count: { _all: true },
        _avg: { scorePercent: true },
      }),
    ]);

    const progressMap = new Map(progresses.map((p) => [p.lessonId, p]));

    let totalLessons = 0;
    let masteredLessons = 0;
    let inProgressLessons = 0;
    let needsReviewLessons = 0;

    const mappedGroups = groups.map((group) => {
      let groupMastered = 0;
      const lessons = group.lessons.map((lesson) => {
        totalLessons += 1;
        const prog = progressMap.get(lesson.id);
        const status = prog?.masteryStatus ?? GrammarMasteryStatus.NOT_STARTED;

        if (status === GrammarMasteryStatus.MASTERED) {
          masteredLessons += 1;
          groupMastered += 1;
        } else if (status === GrammarMasteryStatus.IN_PROGRESS) {
          inProgressLessons += 1;
        } else if (status === GrammarMasteryStatus.NEEDS_REVIEW) {
          needsReviewLessons += 1;
        }

        return {
          id: lesson.id,
          code: lesson.code,
          titleEn: lesson.titleEn,
          titleVi: lesson.titleVi,
          level: lesson.level,
          summaryVi: lesson.summaryVi,
          exerciseCount: lesson._count.exercises,
          progress: {
            masteryStatus: status,
            bestScorePercent: prog?.bestScorePercent ?? 0,
            latestScorePercent: prog?.latestScorePercent ?? 0,
            attemptsCount: prog?.attemptsCount ?? 0,
            lastPracticedAt: prog?.lastPracticedAt ?? null,
          },
        };
      });

      return {
        id: group.id,
        code: group.code,
        nameEn: group.nameEn,
        nameVi: group.nameVi,
        descriptionVi: group.descriptionVi,
        totalLessons: lessons.length,
        masteredCount: groupMastered,
        lessons,
      };
    });

    const totalAttempts = attemptAgg._count._all;
    const avgScorePercent =
      totalAttempts > 0
        ? Number((attemptAgg._avg.scorePercent ?? 0).toFixed(1))
        : null;

    return {
      summary: {
        totalLessons,
        masteredLessons,
        inProgressLessons,
        needsReviewLessons,
        notStartedLessons: Math.max(
          0,
          totalLessons -
            masteredLessons -
            inProgressLessons -
            needsReviewLessons,
        ),
        totalAttempts,
        avgScorePercent,
      },
      groups: mappedGroups,
    };
  }

  /**
   * GRAM-02 & GRAM-05: Xem nội dung bài học ngữ pháp (cấu trúc, cách dùng, lỗi thường gặp, ví dụ) và lịch sử gần nhất.
   */
  async getLessonDetail(userId: string, lessonId: string) {
    const lesson = await this.prisma.grammarLesson.findFirst({
      where: { id: lessonId, isActive: true, group: { isActive: true } },
      include: {
        group: {
          select: { id: true, code: true, nameEn: true, nameVi: true },
        },
        _count: {
          select: {
            exercises: { where: { isActive: true } },
          },
        },
        userProgresses: {
          where: { userId },
          take: 1,
        },
        attempts: {
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            totalQuestions: true,
            correctAnswers: true,
            scorePercent: true,
            createdAt: true,
          },
        },
      },
    });

    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài học ngữ pháp yêu cầu.');
    }

    const prog = lesson.userProgresses[0];

    return {
      id: lesson.id,
      code: lesson.code,
      titleEn: lesson.titleEn,
      titleVi: lesson.titleVi,
      level: lesson.level,
      summaryVi: lesson.summaryVi,
      formulas: lesson.formulas,
      usages: lesson.usages,
      commonMistakes: lesson.commonMistakes,
      group: lesson.group,
      exerciseCount: lesson._count.exercises,
      progress: {
        masteryStatus: prog?.masteryStatus ?? GrammarMasteryStatus.NOT_STARTED,
        bestScorePercent: prog?.bestScorePercent ?? 0,
        latestScorePercent: prog?.latestScorePercent ?? 0,
        attemptsCount: prog?.attemptsCount ?? 0,
        lastPracticedAt: prog?.lastPracticedAt ?? null,
      },
      recentAttempts: lesson.attempts,
    };
  }

  /**
   * GRAM-03: Lấy danh sách câu hỏi bài tập ngữ pháp (KHÔNG lộ đáp án chuẩn trước khi nộp).
   */
  async getLessonExercises(lessonId: string) {
    const lesson = await this.prisma.grammarLesson.findFirst({
      where: { id: lessonId, isActive: true, group: { isActive: true } },
      select: {
        id: true,
        code: true,
        titleEn: true,
        titleVi: true,
        level: true,
        exercises: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            code: true,
            questionType: true,
            promptVi: true,
            sentenceEn: true,
            options: true,
            sortOrder: true,
          },
        },
      },
    });

    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài học ngữ pháp yêu cầu.');
    }

    return {
      lessonId: lesson.id,
      lessonCode: lesson.code,
      lessonTitleVi: lesson.titleVi,
      lessonTitleEn: lesson.titleEn,
      totalQuestions: lesson.exercises.length,
      exercises: lesson.exercises,
    };
  }

  /**
   * GRAM-03, GRAM-04, GRAM-05 & PROG-01: Chấm bài tập ngữ pháp ở Backend, trả giải thích chi tiết và cập nhật mức độ nắm vững.
   */
  async submitLessonExercises(
    userId: string,
    lessonId: string,
    dto: SubmitGrammarLessonDto,
  ) {
    const lesson = await this.prisma.grammarLesson.findFirst({
      where: { id: lessonId, isActive: true, group: { isActive: true } },
      include: {
        exercises: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!lesson) {
      throw new NotFoundException('Không tìm thấy bài học ngữ pháp yêu cầu.');
    }

    if (lesson.exercises.length === 0) {
      throw new BadRequestException(
        'Bài học ngữ pháp này hiện chưa có bài tập nào đang hoạt động.',
      );
    }

    const exerciseMap = new Map(lesson.exercises.map((e) => [e.id, e]));
    const answerMap = new Map<string, string>();
    for (const ans of dto.answers) {
      if (!exerciseMap.has(ans.exerciseId)) {
        throw new BadRequestException(
          'Có câu hỏi không thuộc bài học ngữ pháp hiện tại.',
        );
      }
      answerMap.set(ans.exerciseId, ans.userAnswer);
    }

    let correctAnswers = 0;
    const results = lesson.exercises.map((ex) => {
      const userAnswerRaw = (answerMap.get(ex.id) ?? '').trim();
      const normalizedUser = normalizeGrammarAnswer(userAnswerRaw);

      const acceptedList = Array.isArray(ex.acceptedAnswers)
        ? (ex.acceptedAnswers as string[])
        : [ex.correctAnswer];

      const isCorrect =
        normalizedUser.length > 0 &&
        acceptedList.some(
          (accepted) => normalizeGrammarAnswer(accepted) === normalizedUser,
        );

      if (isCorrect) {
        correctAnswers += 1;
      }

      return {
        exerciseId: ex.id,
        code: ex.code,
        questionType: ex.questionType,
        promptVi: ex.promptVi,
        sentenceEn: ex.sentenceEn,
        userAnswer: userAnswerRaw,
        correctAnswer: ex.correctAnswer,
        isCorrect,
        explanationVi: ex.explanationVi,
        relatedRuleVi: ex.relatedRuleVi,
        extraExampleEn: ex.extraExampleEn,
        extraExampleVi: ex.extraExampleVi,
      };
    });

    const totalQuestions = lesson.exercises.length;
    const scorePercent =
      totalQuestions > 0
        ? Number(((correctAnswers / totalQuestions) * 100).toFixed(1))
        : 0;
    const masteryStatus = deriveGrammarMasteryStatus(scorePercent);
    const now = new Date();

    const existing = await this.prisma.userGrammarProgress.findUnique({
      where: { userId_lessonId: { userId, lessonId } },
    });
    const bestScorePercent = Math.max(
      existing?.bestScorePercent ?? 0,
      scorePercent,
    );

    const { attempt, progress } = await this.prisma.$transaction(async (tx) => {
      const savedProgress = await tx.userGrammarProgress.upsert({
        where: { userId_lessonId: { userId, lessonId } },
        create: {
          userId,
          lessonId,
          masteryStatus,
          bestScorePercent,
          latestScorePercent: scorePercent,
          attemptsCount: 1,
          lastPracticedAt: now,
        },
        update: {
          masteryStatus,
          bestScorePercent,
          latestScorePercent: scorePercent,
          attemptsCount: { increment: 1 },
          lastPracticedAt: now,
        },
      });

      const createdAttempt = await tx.grammarExerciseAttempt.create({
        data: {
          userId,
          lessonId,
          totalQuestions,
          correctAnswers,
          scorePercent,
          details: results as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.learningActivity.create({
        data: {
          userId,
          moduleType: LearningModuleType.GRAMMAR,
          referenceId: createdAttempt.id,
          score: scorePercent,
          metadata: {
            lessonCode: lesson.code,
            lessonTitleVi: lesson.titleVi,
            correctAnswers,
            totalQuestions,
            masteryStatus,
          } as Prisma.InputJsonValue,
        },
      });

      return { attempt: createdAttempt, progress: savedProgress };
    });

    return {
      attemptId: attempt.id,
      lessonId,
      totalQuestions,
      correctAnswers,
      scorePercent,
      progress: {
        masteryStatus: progress.masteryStatus,
        bestScorePercent: progress.bestScorePercent,
        latestScorePercent: progress.latestScorePercent,
        attemptsCount: progress.attemptsCount,
        lastPracticedAt: progress.lastPracticedAt,
      },
      results,
      createdAt: attempt.createdAt,
    };
  }
}

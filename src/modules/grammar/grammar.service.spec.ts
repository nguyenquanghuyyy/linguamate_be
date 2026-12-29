import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GrammarExerciseType, GrammarMasteryStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  deriveGrammarMasteryStatus,
  GrammarService,
  normalizeGrammarAnswer,
} from './grammar.service';

describe('GrammarService', () => {
  let service: GrammarService;
  let prisma: {
    grammarLesson: { findFirst: jest.Mock };
    userGrammarProgress: { findUnique: jest.Mock; upsert: jest.Mock };
    grammarExerciseAttempt: { create: jest.Mock };
    learningActivity: { create: jest.Mock };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      grammarLesson: { findFirst: jest.fn() },
      userGrammarProgress: { findUnique: jest.fn(), upsert: jest.fn() },
      grammarExerciseAttempt: { create: jest.fn() },
      learningActivity: { create: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    service = new GrammarService(prisma as unknown as PrismaService);
  });

  it('normalizes grammar answers across case, spaces, punctuation, and smart apostrophes', () => {
    expect(normalizeGrammarAnswer("  Doesn’t   understand. ")).toBe(
      "doesn't understand",
    );
    expect(normalizeGrammarAnswer('THE')).toBe('the');
  });

  it('derives mastery status accurately (<60 NEEDS_REVIEW, 60-79 IN_PROGRESS, >=80 MASTERED)', () => {
    expect(deriveGrammarMasteryStatus(50)).toBe(
      GrammarMasteryStatus.NEEDS_REVIEW,
    );
    expect(deriveGrammarMasteryStatus(75)).toBe(
      GrammarMasteryStatus.IN_PROGRESS,
    );
    expect(deriveGrammarMasteryStatus(80)).toBe(GrammarMasteryStatus.MASTERED);
    expect(deriveGrammarMasteryStatus(100)).toBe(GrammarMasteryStatus.MASTERED);
  });

  it('throws NotFoundException when lesson does not exist', async () => {
    prisma.grammarLesson.findFirst.mockResolvedValue(null);
    await expect(service.getLessonExercises('bad-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('grades exercises accurately, supports alternate accepted answers, returns explanations, and records LearningActivity', async () => {
    prisma.grammarLesson.findFirst.mockResolvedValue({
      id: 'lesson-1',
      code: 'GRAM-L01',
      titleVi: 'Thì Hiện tại đơn',
      exercises: [
        {
          id: 'ex-1',
          code: 'GRAM-EX-001',
          questionType: GrammarExerciseType.FILL_BLANK,
          promptVi: 'Chia động từ',
          sentenceEn: 'David ______ (not/understand)',
          correctAnswer: "doesn't understand",
          acceptedAnswers: ["doesn't understand", 'does not understand'],
          explanationVi: 'Giải thích 1',
          relatedRuleVi: 'Quy tắc 1',
          extraExampleEn: 'She does not know.',
          extraExampleVi: 'Cô ấy không biết.',
        },
        {
          id: 'ex-2',
          code: 'GRAM-EX-002',
          questionType: GrammarExerciseType.ERROR_CORRECTION,
          promptVi: 'Sửa lỗi',
          sentenceEn: 'Does she lives here?',
          correctAnswer: 'live',
          acceptedAnswers: ['live'],
          explanationVi: 'Giải thích 2',
          relatedRuleVi: 'Quy tắc 2',
          extraExampleEn: 'Does he work here?',
          extraExampleVi: 'Anh ấy có làm ở đây không?',
        },
      ],
    });
    prisma.userGrammarProgress.findUnique.mockResolvedValue(null);
    prisma.userGrammarProgress.upsert.mockResolvedValue({
      masteryStatus: GrammarMasteryStatus.NEEDS_REVIEW,
      bestScorePercent: 50,
      latestScorePercent: 50,
      attemptsCount: 1,
      lastPracticedAt: new Date(),
    });
    prisma.grammarExerciseAttempt.create.mockResolvedValue({
      id: 'att-1',
      createdAt: new Date(),
    });

    const res = await service.submitLessonExercises('user-1', 'lesson-1', {
      answers: [
        { exerciseId: 'ex-1', userAnswer: 'Does not understand' },
        { exerciseId: 'ex-2', userAnswer: 'lives' },
      ],
    });

    expect(res.totalQuestions).toBe(2);
    expect(res.correctAnswers).toBe(1);
    expect(res.scorePercent).toBe(50);
    expect(res.progress.masteryStatus).toBe(GrammarMasteryStatus.NEEDS_REVIEW);
    expect(res.results[0].isCorrect).toBe(true);
    expect(res.results[1].isCorrect).toBe(false);
    expect(res.results[1].explanationVi).toBe('Giải thích 2');
    expect(prisma.learningActivity.create).toHaveBeenCalledTimes(1);
  });

  it('rejects answers referencing an exercise not belonging to the lesson', async () => {
    prisma.grammarLesson.findFirst.mockResolvedValue({
      id: 'lesson-1',
      code: 'GRAM-L01',
      titleVi: 'Thì Hiện tại đơn',
      exercises: [{ id: 'ex-1' }],
    });

    await expect(
      service.submitLessonExercises('user-1', 'lesson-1', {
        answers: [{ exerciseId: 'ex-foreign', userAnswer: 'test' }],
      }),
    ).rejects.toThrow(BadRequestException);
  });
});

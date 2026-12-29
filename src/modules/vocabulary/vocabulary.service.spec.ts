import { BadRequestException, NotFoundException } from '@nestjs/common';
import { VocabularyMemoryStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { VocabularyQuestionType } from './dto/vocabulary.dto';
import { VocabularyService } from './vocabulary.service';

describe('VocabularyService', () => {
  let service: VocabularyService;
  let prisma: {
    vocabularyWord: {
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
    };
    userWordProgress: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      upsert: jest.Mock;
    };
    vocabularyQuizAttempt: {
      create: jest.Mock;
    };
    learningActivity: {
      create: jest.Mock;
    };
    $transaction: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      vocabularyWord: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
      userWordProgress: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        upsert: jest.fn(),
      },
      vocabularyQuizAttempt: {
        create: jest.fn(),
      },
      learningActivity: {
        create: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: typeof prisma) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    service = new VocabularyService(prisma as unknown as PrismaService);
  });

  it('throws NotFoundException when toggling favorite on unknown word', async () => {
    prisma.vocabularyWord.findFirst.mockResolvedValue(null);
    await expect(
      service.toggleFavorite('user-1', 'bad-id', {}),
    ).rejects.toThrow(NotFoundException);
  });

  it('resets word to SRS Level 1 (2 phút) and flags review when flashcard is not remembered', async () => {
    prisma.vocabularyWord.findFirst.mockResolvedValue({
      id: 'w-1',
      code: 'WORD-001',
      word: 'schedule',
      topicId: 't-1',
    });
    prisma.userWordProgress.findUnique.mockResolvedValue({ srsLevel: 3 });
    const nextReviewAt = new Date(Date.now() + 2 * 60 * 1000);
    prisma.userWordProgress.upsert.mockResolvedValue({
      isFavorite: false,
      memoryStatus: VocabularyMemoryStatus.LEARNING,
      srsLevel: 1,
      nextReviewAt,
      needsReview: true,
      correctCount: 2,
      incorrectCount: 1,
      lastReviewedAt: new Date(),
    });

    const res = await service.recordFlashcardReview('user-1', 'w-1', {
      remembered: false,
    });

    expect(res.transition.previousLevel).toBe(3);
    expect(res.transition.nextLevel).toBe(1);
    expect(res.transition.intervalLabelVi).toBe('2 phút');
    expect(res.progress.srsLevel).toBe(1);
    expect(res.progress.needsReview).toBe(true);
    expect(prisma.learningActivity.create).toHaveBeenCalledTimes(1);
  });

  it('promotes SRS level on remembered flashcard (Level 4 -> Level 5 Vững vàng / 3 ngày)', async () => {
    prisma.vocabularyWord.findFirst.mockResolvedValue({
      id: 'w-1',
      code: 'WORD-001',
      word: 'schedule',
      topicId: 't-1',
    });
    prisma.userWordProgress.findUnique.mockResolvedValue({ srsLevel: 4 });
    const nextReviewAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    prisma.userWordProgress.upsert.mockResolvedValue({
      isFavorite: false,
      memoryStatus: VocabularyMemoryStatus.MASTERED,
      srsLevel: 5,
      nextReviewAt,
      needsReview: false,
      correctCount: 5,
      incorrectCount: 0,
      lastReviewedAt: new Date(),
    });

    const res = await service.recordFlashcardReview('user-1', 'w-1', {
      remembered: true,
    });

    expect(res.transition.previousLevel).toBe(4);
    expect(res.transition.nextLevel).toBe(5);
    expect(res.transition.levelNameVi).toBe('Vững vàng');
    expect(res.transition.intervalLabelVi).toBe('3 ngày');
    expect(res.progress.memoryStatus).toBe(VocabularyMemoryStatus.MASTERED);
  });

  it('grades quiz answers accurately and computes SRS level transitions for each word', async () => {
    prisma.vocabularyWord.findMany.mockResolvedValue([
      {
        id: 'w-1',
        word: 'schedule',
        phoneticIpa: '/ˈskedʒuːl/',
        partOfSpeech: 'noun',
        meaningVi: 'lịch trình, thời gian biểu',
        explanationVi: 'Giải thích',
        exampleEn: 'Check my schedule.',
        exampleVi: 'Kiểm tra lịch trình.',
      },
      {
        id: 'w-2',
        word: 'deadline',
        phoneticIpa: '/ˈdedlaɪn/',
        partOfSpeech: 'noun',
        meaningVi: 'hạn chót hoàn thành',
        explanationVi: 'Giải thích 2',
        exampleEn: 'Meet the deadline.',
        exampleVi: 'Kịp hạn chót.',
      },
    ]);
    prisma.userWordProgress.findMany.mockResolvedValue([
      { wordId: 'w-1', srsLevel: 1 },
      { wordId: 'w-2', srsLevel: 4 },
    ]);
    prisma.userWordProgress.upsert.mockResolvedValue({});
    prisma.vocabularyQuizAttempt.create.mockResolvedValue({
      id: 'quiz-1',
      createdAt: new Date(),
    });

    const res = await service.submitQuiz('user-1', {
      answers: [
        {
          wordId: 'w-1',
          questionType: VocabularyQuestionType.FILL_BLANK,
          userAnswer: 'Schedule',
        },
        {
          wordId: 'w-2',
          questionType: VocabularyQuestionType.MATCH_MEANING,
          userAnswer: 'wrong-word',
        },
      ],
    });

    expect(res.totalQuestions).toBe(2);
    expect(res.correctAnswers).toBe(1);
    expect(res.scorePercent).toBe(50);
    expect(res.results[0]).toMatchObject({
      isCorrect: true,
      previousSrsLevel: 1,
      nextSrsLevel: 2,
      srsLevelNameVi: 'Làm quen',
      nextIntervalLabelVi: '15 phút',
    });
    expect(res.results[1]).toMatchObject({
      isCorrect: false,
      previousSrsLevel: 4,
      nextSrsLevel: 1,
      srsLevelNameVi: 'Mới học',
      nextIntervalLabelVi: '2 phút',
    });
    expect(prisma.userWordProgress.upsert).toHaveBeenCalledTimes(2);
  });

  it('rejects duplicate wordIds in submitQuiz to prevent score/count manipulation', async () => {
    await expect(
      service.submitQuiz('user-1', {
        answers: [
          {
            wordId: 'w-1',
            questionType: VocabularyQuestionType.FILL_BLANK,
            userAnswer: 'schedule',
          },
          {
            wordId: 'w-1',
            questionType: VocabularyQuestionType.FILL_BLANK,
            userAnswer: 'schedule',
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('combines favoritesOnly, srsLevel, and reviewOnly into one userProgresses filter without overwriting', async () => {
    prisma.vocabularyWord.findMany.mockResolvedValue([]);

    await service.listWords('user-1', {
      favoritesOnly: 'true',
      srsLevel: 2,
      reviewOnly: 'true',
    });

    expect(prisma.vocabularyWord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userProgresses: {
            some: expect.objectContaining({
              userId: 'user-1',
              isFavorite: true,
              srsLevel: 2,
              OR: expect.any(Array),
            }),
          },
        }),
      }),
    );
  });
});

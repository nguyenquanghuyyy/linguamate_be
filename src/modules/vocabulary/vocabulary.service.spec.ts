import { NotFoundException } from '@nestjs/common';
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
    };
    userWordProgress: {
      findUnique: jest.Mock;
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
      },
      userWordProgress: {
        findUnique: jest.fn(),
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

  it('marks word as needing review when flashcard is not remembered (VOC-05 & VOC-07)', async () => {
    prisma.vocabularyWord.findFirst.mockResolvedValue({
      id: 'w-1',
      code: 'WORD-001',
      word: 'schedule',
      topicId: 't-1',
    });
    prisma.userWordProgress.upsert.mockResolvedValue({
      isFavorite: false,
      memoryStatus: VocabularyMemoryStatus.LEARNING,
      needsReview: true,
      correctCount: 0,
      incorrectCount: 1,
      lastReviewedAt: new Date(),
    });

    const res = await service.recordFlashcardReview('user-1', 'w-1', {
      remembered: false,
    });

    expect(res.progress.needsReview).toBe(true);
    expect(res.progress.memoryStatus).toBe(VocabularyMemoryStatus.LEARNING);
    expect(prisma.learningActivity.create).toHaveBeenCalledTimes(1);
  });

  it('grades quiz answers accurately and flags wrong words for review (VOC-06 & VOC-07)', async () => {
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
    expect(res.results[0].isCorrect).toBe(true);
    expect(res.results[1].isCorrect).toBe(false);
    expect(prisma.userWordProgress.upsert).toHaveBeenCalledTimes(2);
  });
});

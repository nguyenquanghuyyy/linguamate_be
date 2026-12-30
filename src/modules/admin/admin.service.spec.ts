import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  EnglishLevel,
  GrammarExerciseType,
  SentenceTopic,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminService } from './admin.service';

describe('AdminService', () => {
  let service: AdminService;
  let prisma: {
    sampleSentence: {
      create: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    grammarLesson: { findUnique: jest.Mock };
    grammarExercise: { create: jest.Mock };
  };

  beforeEach(() => {
    prisma = {
      sampleSentence: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      grammarLesson: { findUnique: jest.fn() },
      grammarExercise: { create: jest.fn() },
    };
    service = new AdminService(prisma as unknown as PrismaService);
  });

  it('throws ConflictException when creating duplicate sentence code', async () => {
    prisma.sampleSentence.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.createSentence({
        code: 'SENT-001',
        content: 'Hello world',
        phoneticIpa: '/həˈloʊ wɜːrld/',
        vietnameseMeaning: 'Xin chào',
        pronunciationTip: 'Mẹo',
        focusSounds: '/h/',
        topic: SentenceTopic.DAILY_LIFE,
        level: EnglishLevel.BEGINNER,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('soft-hides a sentence instead of hard-deleting when learner attempts exist', async () => {
    prisma.sampleSentence.findUnique.mockResolvedValue({
      id: 's-1',
      _count: { pronunciationAttempts: 3 },
    });
    prisma.sampleSentence.update.mockResolvedValue({ id: 's-1', isActive: false });

    const res = await service.deleteSentence('s-1');
    expect(res.action).toBe('hidden');
    expect(prisma.sampleSentence.update).toHaveBeenCalledWith({
      where: { id: 's-1' },
      data: { isActive: false },
    });
    expect(prisma.sampleSentence.delete).not.toHaveBeenCalled();
  });

  it('hard-deletes a sentence when no learner attempts reference it', async () => {
    prisma.sampleSentence.findUnique.mockResolvedValue({
      id: 's-2',
      _count: { pronunciationAttempts: 0 },
    });
    prisma.sampleSentence.delete.mockResolvedValue({ id: 's-2' });

    const res = await service.deleteSentence('s-2');
    expect(res.action).toBe('deleted');
    expect(prisma.sampleSentence.delete).toHaveBeenCalledWith({
      where: { id: 's-2' },
    });
  });

  it('rejects multiple choice grammar exercise with fewer than 2 options', async () => {
    prisma.grammarLesson.findUnique.mockResolvedValue({ id: 'l-1' });

    await expect(
      service.createGrammarExercise({
        lessonId: 'l-1',
        code: 'GRAM-EX-999',
        questionType: GrammarExerciseType.MULTIPLE_CHOICE,
        promptVi: 'Chọn đáp án',
        sentenceEn: 'She ______ here.',
        options: ['only-one'],
        correctAnswer: 'only-one',
        explanationVi: 'Giải thích',
        relatedRuleVi: 'Quy tắc',
        extraExampleEn: 'Ex',
        extraExampleVi: 'Ví dụ',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects multiple choice grammar exercise when correctAnswer is not among options', async () => {
    prisma.grammarLesson.findUnique.mockResolvedValue({ id: 'l-1' });

    await expect(
      service.createGrammarExercise({
        lessonId: 'l-1',
        code: 'GRAM-EX-998',
        questionType: GrammarExerciseType.MULTIPLE_CHOICE,
        promptVi: 'Chọn đáp án',
        sentenceEn: 'She ______ here.',
        options: ['works', 'work'],
        correctAnswer: 'working',
        explanationVi: 'Giải thích',
        relatedRuleVi: 'Quy tắc',
        extraExampleEn: 'Ex',
        extraExampleVi: 'Ví dụ',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('does not overwrite sentence audioUrl with empty string when dto.audioUrl is blank', async () => {
    prisma.sampleSentence.findUnique.mockResolvedValue({
      id: 's-1',
      audioUrl: '/audio/sentences/SENT-001.wav',
    });
    prisma.sampleSentence.update.mockResolvedValue({
      id: 's-1',
      audioUrl: '/audio/sentences/SENT-001.wav',
    });

    await service.updateSentence('s-1', { audioUrl: '   ' });
    expect(prisma.sampleSentence.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          audioUrl: undefined,
        }),
      }),
    );
  });
});

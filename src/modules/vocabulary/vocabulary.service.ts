import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  LearningModuleType,
  Prisma,
  VocabularyMemoryStatus,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  FlashcardReviewDto,
  GenerateQuizDto,
  QueryVocabularyWordsDto,
  SubmitQuizDto,
  ToggleFavoriteDto,
  VocabularyQuestionType,
  VocabularyQuizSource,
} from './dto/vocabulary.dto';

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function maskWordInExample(exampleEn: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escaped}(s|es|ed|ing|d)?\\b`, 'gi');
  if (regex.test(exampleEn)) {
    return exampleEn.replace(regex, '______');
  }
  return exampleEn.replace(new RegExp(escaped, 'gi'), '______');
}

@Injectable()
export class VocabularyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * VOC-01 & VOC-07: Duyệt cây Chủ điểm -> Chủ đề kèm số lượng từ và tiến độ cá nhân.
   */
  async getCategoriesAndOverview(userId: string) {
    const [categories, userProgresses, totalWords] = await Promise.all([
      this.prisma.vocabularyCategory.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: {
          id: true,
          code: true,
          nameEn: true,
          nameVi: true,
          descriptionVi: true,
          sortOrder: true,
          topics: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
            select: {
              id: true,
              code: true,
              nameEn: true,
              nameVi: true,
              descriptionVi: true,
              level: true,
              sortOrder: true,
              words: {
                where: { isActive: true },
                select: { id: true },
              },
            },
          },
        },
      }),
      this.prisma.userWordProgress.findMany({
        where: { userId, word: { isActive: true } },
        select: {
          wordId: true,
          isFavorite: true,
          memoryStatus: true,
          needsReview: true,
        },
      }),
      this.prisma.vocabularyWord.count({ where: { isActive: true } }),
    ]);

    const progressMap = new Map(userProgresses.map((p) => [p.wordId, p]));

    let masteredCount = 0;
    let learningCount = 0;
    let needsReviewCount = 0;
    let favoriteCount = 0;

    for (const p of userProgresses) {
      if (p.memoryStatus === VocabularyMemoryStatus.MASTERED) masteredCount += 1;
      if (p.memoryStatus === VocabularyMemoryStatus.LEARNING) learningCount += 1;
      if (p.needsReview) needsReviewCount += 1;
      if (p.isFavorite) favoriteCount += 1;
    }

    const mappedCategories = categories.map((cat) => {
      let categoryWordCount = 0;
      const topics = cat.topics.map((top) => {
        const wordCount = top.words.length;
        categoryWordCount += wordCount;
        const topicMastered = top.words.filter(
          (w) =>
            progressMap.get(w.id)?.memoryStatus ===
            VocabularyMemoryStatus.MASTERED,
        ).length;
        return {
          id: top.id,
          code: top.code,
          nameEn: top.nameEn,
          nameVi: top.nameVi,
          descriptionVi: top.descriptionVi,
          level: top.level,
          wordCount,
          masteredCount: topicMastered,
        };
      });

      return {
        id: cat.id,
        code: cat.code,
        nameEn: cat.nameEn,
        nameVi: cat.nameVi,
        descriptionVi: cat.descriptionVi,
        totalWords: categoryWordCount,
        topics,
      };
    });

    return {
      summary: {
        totalWords,
        masteredCount,
        learningCount,
        needsReviewCount,
        favoriteCount,
      },
      categories: mappedCategories,
    };
  }

  /**
   * VOC-01, VOC-04, VOC-07: Danh sách từ vựng theo chủ đề / yêu thích / từ cần ôn / tìm kiếm.
   */
  async listWords(userId: string, query: QueryVocabularyWordsDto) {
    const favoritesOnly = query.favoritesOnly === 'true';
    const reviewOnly = query.reviewOnly === 'true';
    const keyword = query.search?.trim();

    const where: Prisma.VocabularyWordWhereInput = {
      isActive: true,
      ...(query.topicId ? { topicId: query.topicId } : {}),
      ...(keyword
        ? {
            OR: [
              { word: { contains: keyword, mode: 'insensitive' } },
              { meaningVi: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(favoritesOnly
        ? {
            userProgresses: {
              some: { userId, isFavorite: true },
            },
          }
        : {}),
      ...(reviewOnly
        ? {
            userProgresses: {
              some: {
                userId,
                OR: [
                  { needsReview: true },
                  { memoryStatus: VocabularyMemoryStatus.LEARNING },
                ],
              },
            },
          }
        : {}),
    };

    const words = await this.prisma.vocabularyWord.findMany({
      where,
      orderBy: [{ topic: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      include: {
        topic: {
          select: {
            id: true,
            code: true,
            nameEn: true,
            nameVi: true,
            level: true,
            category: {
              select: { id: true, code: true, nameEn: true, nameVi: true },
            },
          },
        },
        userProgresses: {
          where: { userId },
          take: 1,
        },
      },
    });

    const mapped = words.map((w) => {
      const prog = w.userProgresses[0];
      return {
        id: w.id,
        code: w.code,
        topicId: w.topicId,
        word: w.word,
        phoneticIpa: w.phoneticIpa,
        partOfSpeech: w.partOfSpeech,
        meaningVi: w.meaningVi,
        explanationVi: w.explanationVi,
        exampleEn: w.exampleEn,
        exampleVi: w.exampleVi,
        audioUrl: w.audioUrl,
        topic: w.topic,
        progress: {
          isFavorite: prog?.isFavorite ?? false,
          memoryStatus: prog?.memoryStatus ?? VocabularyMemoryStatus.NEW,
          needsReview: prog?.needsReview ?? false,
          correctCount: prog?.correctCount ?? 0,
          incorrectCount: prog?.incorrectCount ?? 0,
          lastReviewedAt: prog?.lastReviewedAt ?? null,
        },
      };
    });

    // Khi lọc Từ cần ôn (VOC-07), ưu tiên sắp xếp từ sai nhiều nhất lên đầu
    if (reviewOnly) {
      mapped.sort(
        (a, b) => b.progress.incorrectCount - a.progress.incorrectCount,
      );
    }

    return { items: mapped, total: mapped.length };
  }

  /**
   * VOC-02 & VOC-03: Xem chi tiết 1 từ vựng kèm audio và trạng thái cá nhân.
   */
  async getWordDetail(userId: string, wordId: string) {
    const w = await this.prisma.vocabularyWord.findFirst({
      where: { id: wordId, isActive: true },
      include: {
        topic: {
          select: {
            id: true,
            code: true,
            nameEn: true,
            nameVi: true,
            level: true,
            category: {
              select: { id: true, code: true, nameEn: true, nameVi: true },
            },
          },
        },
        userProgresses: {
          where: { userId },
          take: 1,
        },
      },
    });

    if (!w) {
      throw new NotFoundException('Không tìm thấy từ vựng yêu cầu.');
    }

    const prog = w.userProgresses[0];
    return {
      id: w.id,
      code: w.code,
      topicId: w.topicId,
      word: w.word,
      phoneticIpa: w.phoneticIpa,
      partOfSpeech: w.partOfSpeech,
      meaningVi: w.meaningVi,
      explanationVi: w.explanationVi,
      exampleEn: w.exampleEn,
      exampleVi: w.exampleVi,
      audioUrl: w.audioUrl,
      topic: w.topic,
      progress: {
        isFavorite: prog?.isFavorite ?? false,
        memoryStatus: prog?.memoryStatus ?? VocabularyMemoryStatus.NEW,
        needsReview: prog?.needsReview ?? false,
        correctCount: prog?.correctCount ?? 0,
        incorrectCount: prog?.incorrectCount ?? 0,
        lastReviewedAt: prog?.lastReviewedAt ?? null,
      },
    };
  }

  /**
   * VOC-04: Đánh dấu / bỏ đánh dấu từ yêu thích riêng cho từng tài khoản.
   */
  async toggleFavorite(
    userId: string,
    wordId: string,
    dto: ToggleFavoriteDto,
  ) {
    const word = await this.prisma.vocabularyWord.findFirst({
      where: { id: wordId, isActive: true },
      select: { id: true },
    });
    if (!word) {
      throw new NotFoundException('Không tìm thấy từ vựng.');
    }

    const existing = await this.prisma.userWordProgress.findUnique({
      where: { userId_wordId: { userId, wordId } },
    });

    const nextFavorite =
      dto.isFavorite !== undefined ? dto.isFavorite : !existing?.isFavorite;

    const updated = await this.prisma.userWordProgress.upsert({
      where: { userId_wordId: { userId, wordId } },
      create: {
        userId,
        wordId,
        isFavorite: nextFavorite,
      },
      update: {
        isFavorite: nextFavorite,
      },
    });

    return {
      wordId,
      isFavorite: updated.isFavorite,
    };
  }

  /**
   * VOC-05 & VOC-07 & PROG-01: Ghi nhận kết quả ôn Flashcard (Đã nhớ / Chưa nhớ).
   */
  async recordFlashcardReview(
    userId: string,
    wordId: string,
    dto: FlashcardReviewDto,
  ) {
    const word = await this.prisma.vocabularyWord.findFirst({
      where: { id: wordId, isActive: true },
      select: { id: true, code: true, word: true, topicId: true },
    });
    if (!word) {
      throw new NotFoundException('Không tìm thấy từ vựng.');
    }

    const now = new Date();
    const memoryStatus = dto.remembered
      ? VocabularyMemoryStatus.MASTERED
      : VocabularyMemoryStatus.LEARNING;
    const needsReview = !dto.remembered;

    const progress = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.userWordProgress.upsert({
        where: { userId_wordId: { userId, wordId } },
        create: {
          userId,
          wordId,
          memoryStatus,
          needsReview,
          correctCount: dto.remembered ? 1 : 0,
          incorrectCount: dto.remembered ? 0 : 1,
          lastReviewedAt: now,
        },
        update: {
          memoryStatus,
          needsReview,
          correctCount: dto.remembered ? { increment: 1 } : undefined,
          incorrectCount: !dto.remembered ? { increment: 1 } : undefined,
          lastReviewedAt: now,
        },
      });

      await tx.learningActivity.create({
        data: {
          userId,
          moduleType: LearningModuleType.VOCABULARY,
          referenceId: word.id,
          score: dto.remembered ? 100 : 0,
          metadata: {
            activityKind: 'FLASHCARD',
            wordCode: word.code,
            word: word.word,
            remembered: dto.remembered,
          } as Prisma.InputJsonValue,
        },
      });

      return saved;
    });

    return {
      wordId,
      progress: {
        isFavorite: progress.isFavorite,
        memoryStatus: progress.memoryStatus,
        needsReview: progress.needsReview,
        correctCount: progress.correctCount,
        incorrectCount: progress.incorrectCount,
        lastReviewedAt: progress.lastReviewedAt,
      },
    };
  }

  /**
   * VOC-06: Tạo bộ câu hỏi kiểm tra từ vựng (Trắc nghiệm, Ghép nghĩa, Điền từ) không lộ đáp án.
   */
  async generateQuiz(userId: string, query: GenerateQuizDto) {
    const source = query.source ?? VocabularyQuizSource.TOPIC;
    const desiredCount = query.count ?? 8;

    const listResult = await this.listWords(userId, {
      topicId: source === VocabularyQuizSource.TOPIC ? query.topicId : undefined,
      favoritesOnly:
        source === VocabularyQuizSource.FAVORITES ? 'true' : undefined,
      reviewOnly: source === VocabularyQuizSource.REVIEW ? 'true' : undefined,
    });

    if (listResult.items.length === 0) {
      throw new BadRequestException(
        'Không có đủ từ vựng trong nhóm đã chọn để tạo bài kiểm tra.',
      );
    }

    // Kho từ nhiễu để tạo 4 phương án lựa chọn chất lượng
    const allWords = await this.prisma.vocabularyWord.findMany({
      where: { isActive: true },
      select: { id: true, word: true, meaningVi: true },
    });

    const selectedWords = shuffleArray(listResult.items).slice(0, desiredCount);
    const questionTypes = [
      VocabularyQuestionType.MULTIPLE_CHOICE,
      VocabularyQuestionType.MATCH_MEANING,
      VocabularyQuestionType.FILL_BLANK,
    ];

    const questions = selectedWords.map((item, idx) => {
      const qType = questionTypes[idx % questionTypes.length];
      const distractors = shuffleArray(
        allWords.filter((w) => w.id !== item.id),
      ).slice(0, 3);

      if (qType === VocabularyQuestionType.MULTIPLE_CHOICE) {
        const options = shuffleArray([
          item.meaningVi,
          ...distractors.map((d) => d.meaningVi),
        ]);
        return {
          wordId: item.id,
          questionType: qType,
          prompt: `Nghĩa tiếng Việt phù hợp nhất của từ "${item.word}" (${item.phoneticIpa} – ${item.partOfSpeech}) là gì?`,
          options,
        };
      }

      if (qType === VocabularyQuestionType.MATCH_MEANING) {
        const options = shuffleArray([
          item.word,
          ...distractors.map((d) => d.word),
        ]);
        return {
          wordId: item.id,
          questionType: qType,
          prompt: `Chọn từ tiếng Anh tương ứng với nghĩa: "${item.meaningVi}" (${item.partOfSpeech})`,
          options,
        };
      }

      return {
        wordId: item.id,
        questionType: VocabularyQuestionType.FILL_BLANK,
        prompt: `Điền từ tiếng Anh còn thiếu vào chỗ trống:`,
        maskedExampleEn: maskWordInExample(item.exampleEn, item.word),
        hintVi: `${item.meaningVi} (${item.partOfSpeech}, bắt đầu bằng chữ "${item.word[0].toUpperCase()}")`,
      };
    });

    return {
      source,
      topicId: query.topicId ?? null,
      totalQuestions: questions.length,
      questions,
    };
  }

  /**
   * VOC-06, VOC-07 & PROG-01: Chấm điểm bài kiểm tra ở Backend, giải thích đáp án và cập nhật từ cần ôn.
   */
  async submitQuiz(userId: string, dto: SubmitQuizDto) {
    const wordIds = Array.from(new Set(dto.answers.map((a) => a.wordId)));
    const words = await this.prisma.vocabularyWord.findMany({
      where: { id: { in: wordIds }, isActive: true },
    });

    if (words.length !== wordIds.length) {
      throw new BadRequestException(
        'Một hoặc nhiều từ vựng trong bài nộp không hợp lệ.',
      );
    }

    const wordMap = new Map(words.map((w) => [w.id, w]));
    let correctAnswers = 0;

    const results = dto.answers.map((ans) => {
      const target = wordMap.get(ans.wordId)!;
      const trimmedUser = ans.userAnswer.trim();

      let isCorrect = false;
      let expectedAnswer = target.word;

      if (ans.questionType === VocabularyQuestionType.MULTIPLE_CHOICE) {
        expectedAnswer = target.meaningVi;
        isCorrect =
          trimmedUser.toLowerCase() === target.meaningVi.trim().toLowerCase();
      } else {
        expectedAnswer = target.word;
        isCorrect =
          trimmedUser.toLowerCase() === target.word.trim().toLowerCase();
      }

      if (isCorrect) {
        correctAnswers += 1;
      }

      return {
        wordId: target.id,
        word: target.word,
        phoneticIpa: target.phoneticIpa,
        partOfSpeech: target.partOfSpeech,
        questionType: ans.questionType,
        userAnswer: trimmedUser,
        correctAnswer: expectedAnswer,
        isCorrect,
        meaningVi: target.meaningVi,
        explanationVi: target.explanationVi,
        exampleEn: target.exampleEn,
        exampleVi: target.exampleVi,
      };
    });

    const totalQuestions = dto.answers.length;
    const scorePercent = Number(
      ((correctAnswers / totalQuestions) * 100).toFixed(1),
    );
    const now = new Date();

    const quizAttempt = await this.prisma.$transaction(async (tx) => {
      // Cập nhật mức độ ghi nhớ cho từng từ (VOC-07)
      for (const item of results) {
        await tx.userWordProgress.upsert({
          where: { userId_wordId: { userId, wordId: item.wordId } },
          create: {
            userId,
            wordId: item.wordId,
            memoryStatus: item.isCorrect
              ? VocabularyMemoryStatus.MASTERED
              : VocabularyMemoryStatus.LEARNING,
            needsReview: !item.isCorrect,
            correctCount: item.isCorrect ? 1 : 0,
            incorrectCount: item.isCorrect ? 0 : 1,
            lastReviewedAt: now,
          },
          update: {
            memoryStatus: item.isCorrect
              ? VocabularyMemoryStatus.MASTERED
              : VocabularyMemoryStatus.LEARNING,
            needsReview: !item.isCorrect,
            correctCount: item.isCorrect ? { increment: 1 } : undefined,
            incorrectCount: !item.isCorrect ? { increment: 1 } : undefined,
            lastReviewedAt: now,
          },
        });
      }

      const createdQuiz = await tx.vocabularyQuizAttempt.create({
        data: {
          userId,
          topicId: dto.topicId ?? null,
          sourceMode: dto.source ?? VocabularyQuizSource.TOPIC,
          totalQuestions,
          correctAnswers,
          scorePercent,
          details: results as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.learningActivity.create({
        data: {
          userId,
          moduleType: LearningModuleType.VOCABULARY,
          referenceId: createdQuiz.id,
          score: scorePercent,
          metadata: {
            activityKind: 'QUIZ',
            totalQuestions,
            correctAnswers,
            sourceMode: dto.source ?? VocabularyQuizSource.TOPIC,
          } as Prisma.InputJsonValue,
        },
      });

      return createdQuiz;
    });

    return {
      attemptId: quizAttempt.id,
      totalQuestions,
      correctAnswers,
      scorePercent,
      results,
      createdAt: quizAttempt.createdAt,
    };
  }
}

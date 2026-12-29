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
  QuerySrsSessionDto,
  QueryVocabularyWordsDto,
  SubmitQuizDto,
  ToggleFavoriteDto,
  VocabularyQuestionType,
  VocabularyQuizSource,
} from './dto/vocabulary.dto';
import {
  computeNextSrsState,
  getSrsLevelDefinition,
  isWordDueForReview,
  SRS_LEVEL_DEFINITIONS,
} from './srs.util';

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

interface RawUserProgress {
  isFavorite: boolean;
  memoryStatus: VocabularyMemoryStatus;
  srsLevel: number;
  nextReviewAt: Date | null;
  needsReview: boolean;
  correctCount: number;
  incorrectCount: number;
  lastReviewedAt: Date | null;
}

const ACTIVE_WORD_WHERE: Prisma.VocabularyWordWhereInput = {
  isActive: true,
  topic: {
    isActive: true,
    category: { isActive: true },
  },
};

@Injectable()
export class VocabularyService {
  constructor(private readonly prisma: PrismaService) {}

  private formatProgress(prog: RawUserProgress | undefined, now = new Date()) {
    const srsLevel = prog?.srsLevel ?? 0;
    const def = getSrsLevelDefinition(srsLevel);
    const nextReviewAt = prog?.nextReviewAt ?? null;
    const isDue = isWordDueForReview(srsLevel, nextReviewAt, now);

    return {
      isFavorite: prog?.isFavorite ?? false,
      memoryStatus: prog?.memoryStatus ?? VocabularyMemoryStatus.NEW,
      srsLevel,
      srsLevelNameVi: def ? def.nameVi : 'Chưa học',
      srsIntervalLabelVi: def ? def.intervalLabelVi : null,
      nextReviewAt,
      isDue,
      needsReview: isDue || Boolean(prog?.needsReview),
      correctCount: prog?.correctCount ?? 0,
      incorrectCount: prog?.incorrectCount ?? 0,
      lastReviewedAt: prog?.lastReviewedAt ?? null,
    };
  }

  /**
   * Bảng Spaced Repetition 8 bậc (Cấp 1: 2 phút -> Cấp 8: 2 tháng) cho tài khoản hiện tại.
   */
  async getSrsSummary(userId: string) {
    const now = new Date();
    const [totalWords, progresses] = await Promise.all([
      this.prisma.vocabularyWord.count({ where: ACTIVE_WORD_WHERE }),
      this.prisma.userWordProgress.findMany({
        where: {
          userId,
          srsLevel: { gte: 1 },
          word: ACTIVE_WORD_WHERE,
        },
        select: {
          srsLevel: true,
          nextReviewAt: true,
        },
      }),
    ]);

    const levelCounts = new Map<number, { count: number; dueCount: number }>();
    for (const def of SRS_LEVEL_DEFINITIONS) {
      levelCounts.set(def.level, { count: 0, dueCount: 0 });
    }

    let dueTotal = 0;
    let nextUpcomingReviewAt: Date | null = null;

    for (const p of progresses) {
      const bucket = levelCounts.get(p.srsLevel);
      if (!bucket) continue;
      bucket.count += 1;

      if (isWordDueForReview(p.srsLevel, p.nextReviewAt, now)) {
        bucket.dueCount += 1;
        dueTotal += 1;
      } else if (
        p.nextReviewAt &&
        (!nextUpcomingReviewAt ||
          p.nextReviewAt.getTime() < nextUpcomingReviewAt.getTime())
      ) {
        nextUpcomingReviewAt = p.nextReviewAt;
      }
    }

    const levels = SRS_LEVEL_DEFINITIONS.map((def) => {
      const stat = levelCounts.get(def.level) ?? { count: 0, dueCount: 0 };
      return {
        level: def.level,
        nameVi: def.nameVi,
        intervalMinutes: def.intervalMinutes,
        intervalLabelVi: def.intervalLabelVi,
        count: stat.count,
        dueCount: stat.dueCount,
      };
    });

    const learnedTotal = progresses.length;
    const newWordsCount = Math.max(0, totalWords - learnedTotal);

    return {
      totalWords,
      learnedTotal,
      newWordsCount,
      dueTotal,
      nextUpcomingReviewAt,
      ratioNote: 'Ôn trước, học mới sau (≈ 80% ôn / 20% học mới)',
      levels,
    };
  }

  /**
   * Phiên ôn tập ngắt quãng (Spaced Repetition):
   * - Nếu chọn 1 bậc cụ thể (srsLevel = 1..8): lấy các từ thuộc bậc đó (ưu tiên từ đến hạn trước).
   * - Nếu bấm "ÔN TẬP NGAY!" (không lọc bậc): trộn ≈ 80% từ đến hạn ôn tập + 20% từ mới.
   */
  async getSrsSession(userId: string, query: QuerySrsSessionDto) {
    const limit = query.limit ?? 10;
    const now = new Date();

    if (limit <= 0) {
      return {
        items: [],
        distractorPool: [],
        stats: {
          total: 0,
          dueIncluded: 0,
          newIncluded: 0,
          srsLevelFilter: query.srsLevel ?? null,
        },
      };
    }

    const allWords = await this.prisma.vocabularyWord.findMany({
      where: ACTIVE_WORD_WHERE,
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

    const distractorPool = allWords.map((w) => ({
      id: w.id,
      word: w.word,
      phoneticIpa: w.phoneticIpa,
      partOfSpeech: w.partOfSpeech,
      meaningVi: w.meaningVi,
    }));

    const mapped = allWords.map((w) => ({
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
      progress: this.formatProgress(w.userProgresses[0], now),
    }));

    if (query.srsLevel !== undefined) {
      const inLevel = mapped
        .filter((w) => w.progress.srsLevel === query.srsLevel)
        .sort((a, b) => {
          if (a.progress.isDue !== b.progress.isDue) {
            return a.progress.isDue ? -1 : 1;
          }
          const aTime = a.progress.nextReviewAt?.getTime() ?? 0;
          const bTime = b.progress.nextReviewAt?.getTime() ?? 0;
          return aTime - bTime;
        })
        .slice(0, limit);

      return {
        items: inLevel,
        distractorPool,
        stats: {
          total: inLevel.length,
          dueIncluded: inLevel.filter((i) => i.progress.isDue).length,
          newIncluded: 0,
          srsLevelFilter: query.srsLevel,
        },
      };
    }

    // Chế độ mặc định: ≈ 80% ôn tập đến hạn + ≈ 20% học từ mới
    const dueWords = mapped
      .filter((w) => w.progress.isDue)
      .sort((a, b) => {
        if (a.progress.srsLevel !== b.progress.srsLevel) {
          return a.progress.srsLevel - b.progress.srsLevel;
        }
        const aTime = a.progress.nextReviewAt?.getTime() ?? 0;
        const bTime = b.progress.nextReviewAt?.getTime() ?? 0;
        return aTime - bTime;
      });

    const newWords = mapped.filter((w) => w.progress.srsLevel === 0);

    const reviewTarget = Math.round(limit * 0.8);
    const newTarget = limit - reviewTarget;

    const pickedDue = dueWords.slice(0, reviewTarget);
    const pickedNew = newWords.slice(0, newTarget);

    // Bù đủ số lượng phiên học nếu một trong hai nhóm ít hơn chỉ tiêu
    const remainingSlots = limit - (pickedDue.length + pickedNew.length);
    if (remainingSlots > 0) {
      if (dueWords.length > pickedDue.length) {
        pickedDue.push(
          ...dueWords.slice(pickedDue.length, pickedDue.length + remainingSlots),
        );
      } else if (newWords.length > pickedNew.length) {
        pickedNew.push(
          ...newWords.slice(pickedNew.length, pickedNew.length + remainingSlots),
        );
      }
    }

    // Ôn trước, học mới sau
    const items = [...pickedDue, ...pickedNew];

    return {
      items,
      distractorPool,
      stats: {
        total: items.length,
        dueIncluded: pickedDue.length,
        newIncluded: pickedNew.length,
        srsLevelFilter: null,
      },
    };
  }

  /**
   * VOC-01 & VOC-07: Duyệt cây Chủ điểm -> Chủ đề kèm số lượng từ và tiến độ SRS cá nhân.
   */
  async getCategoriesAndOverview(userId: string) {
    const now = new Date();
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
        where: { userId, word: ACTIVE_WORD_WHERE },
        select: {
          wordId: true,
          isFavorite: true,
          memoryStatus: true,
          srsLevel: true,
          nextReviewAt: true,
          needsReview: true,
        },
      }),
      this.prisma.vocabularyWord.count({ where: ACTIVE_WORD_WHERE }),
    ]);

    const progressMap = new Map(userProgresses.map((p) => [p.wordId, p]));

    let masteredCount = 0;
    let learningCount = 0;
    let needsReviewCount = 0;
    let favoriteCount = 0;

    for (const p of userProgresses) {
      if (p.memoryStatus === VocabularyMemoryStatus.MASTERED) masteredCount += 1;
      if (p.memoryStatus === VocabularyMemoryStatus.LEARNING) learningCount += 1;
      if (isWordDueForReview(p.srsLevel, p.nextReviewAt, now) || p.needsReview) {
        needsReviewCount += 1;
      }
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
   * VOC-01, VOC-04, VOC-07: Danh sách từ vựng theo chủ đề / bậc SRS / yêu thích / từ đến hạn ôn / tìm kiếm.
   */
  async listWords(userId: string, query: QueryVocabularyWordsDto) {
    const now = new Date();
    const favoritesOnly = query.favoritesOnly === 'true';
    const reviewOnly = query.reviewOnly === 'true';
    const keyword = query.search?.trim();

    const progressFilter: Prisma.UserWordProgressWhereInput = {
      userId,
      ...(favoritesOnly ? { isFavorite: true } : {}),
      ...(query.srsLevel !== undefined ? { srsLevel: query.srsLevel } : {}),
      ...(reviewOnly
        ? {
            OR: [
              { needsReview: true },
              {
                srsLevel: { gte: 1 },
                nextReviewAt: { lte: now },
              },
            ],
          }
        : {}),
    };
    const hasProgressFilter =
      favoritesOnly || query.srsLevel !== undefined || reviewOnly;

    const where: Prisma.VocabularyWordWhereInput = {
      ...ACTIVE_WORD_WHERE,
      ...(query.topicId ? { topicId: query.topicId } : {}),
      ...(keyword
        ? {
            OR: [
              { word: { contains: keyword, mode: 'insensitive' } },
              { meaningVi: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(hasProgressFilter
        ? {
            userProgresses: {
              some: progressFilter,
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

    const mapped = words.map((w) => ({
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
      progress: this.formatProgress(w.userProgresses[0], now),
    }));

    if (reviewOnly) {
      mapped.sort((a, b) => {
        if (a.progress.srsLevel !== b.progress.srsLevel) {
          return a.progress.srsLevel - b.progress.srsLevel;
        }
        return (
          (a.progress.nextReviewAt?.getTime() ?? 0) -
          (b.progress.nextReviewAt?.getTime() ?? 0)
        );
      });
    }

    return { items: mapped, total: mapped.length };
  }

  /**
   * VOC-02 & VOC-03: Xem chi tiết 1 từ vựng kèm audio và tiến độ SRS cá nhân.
   */
  async getWordDetail(userId: string, wordId: string) {
    const w = await this.prisma.vocabularyWord.findFirst({
      where: { id: wordId, ...ACTIVE_WORD_WHERE },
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
      progress: this.formatProgress(w.userProgresses[0]),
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
      where: { id: wordId, ...ACTIVE_WORD_WHERE },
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
   * VOC-05 & VOC-07 & PROG-01: Ghi nhận kết quả ôn Flashcard theo thuật toán Spaced Repetition 8 bậc.
   */
  async recordFlashcardReview(
    userId: string,
    wordId: string,
    dto: FlashcardReviewDto,
  ) {
    const word = await this.prisma.vocabularyWord.findFirst({
      where: { id: wordId, ...ACTIVE_WORD_WHERE },
      select: { id: true, code: true, word: true, topicId: true },
    });
    if (!word) {
      throw new NotFoundException('Không tìm thấy từ vựng.');
    }

    const now = new Date();
    const existing = await this.prisma.userWordProgress.findUnique({
      where: { userId_wordId: { userId, wordId } },
      select: { srsLevel: true },
    });

    const previousLevel = existing?.srsLevel ?? 0;
    const transition = computeNextSrsState(previousLevel, dto.remembered, now);

    const progress = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.userWordProgress.upsert({
        where: { userId_wordId: { userId, wordId } },
        create: {
          userId,
          wordId,
          srsLevel: transition.nextLevel,
          nextReviewAt: transition.nextReviewAt,
          memoryStatus: transition.memoryStatus,
          needsReview: transition.needsReview,
          correctCount: dto.remembered ? 1 : 0,
          incorrectCount: dto.remembered ? 0 : 1,
          lastReviewedAt: now,
        },
        update: {
          srsLevel: transition.nextLevel,
          nextReviewAt: transition.nextReviewAt,
          memoryStatus: transition.memoryStatus,
          needsReview: transition.needsReview,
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
            activityKind: 'FLASHCARD_SRS',
            wordCode: word.code,
            word: word.word,
            remembered: dto.remembered,
            previousSrsLevel: previousLevel,
            nextSrsLevel: transition.nextLevel,
          } as Prisma.InputJsonValue,
        },
      });

      return saved;
    });

    return {
      wordId,
      transition: {
        previousLevel,
        nextLevel: transition.nextLevel,
        levelNameVi: transition.levelNameVi,
        intervalLabelVi: transition.intervalLabelVi,
        nextReviewAt: transition.nextReviewAt,
      },
      progress: this.formatProgress(progress, now),
    };
  }

  /**
   * VOC-06: Tạo bộ câu hỏi kiểm tra từ vựng (hỗ trợ cả nguồn SRS 80/20 và lọc bậc SRS).
   */
  async generateQuiz(userId: string, query: GenerateQuizDto) {
    const source = query.source ?? VocabularyQuizSource.TOPIC;
    const desiredCount = query.count ?? 8;

    let poolItems;
    if (source === VocabularyQuizSource.SRS) {
      const srsRes = await this.getSrsSession(userId, {
        limit: desiredCount,
        srsLevel: query.srsLevel,
      });
      poolItems = srsRes.items;
    } else {
      const listResult = await this.listWords(userId, {
        topicId:
          source === VocabularyQuizSource.TOPIC ? query.topicId : undefined,
        favoritesOnly:
          source === VocabularyQuizSource.FAVORITES ? 'true' : undefined,
        reviewOnly: source === VocabularyQuizSource.REVIEW ? 'true' : undefined,
        srsLevel: query.srsLevel,
      });
      poolItems = listResult.items;
    }

    if (poolItems.length === 0) {
      throw new BadRequestException(
        'Không có đủ từ vựng trong nhóm đã chọn để tạo bài kiểm tra.',
      );
    }

    const allWords = await this.prisma.vocabularyWord.findMany({
      where: ACTIVE_WORD_WHERE,
      select: { id: true, word: true, meaningVi: true },
    });

    const selectedWords = shuffleArray(poolItems).slice(0, desiredCount);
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
   * VOC-06, VOC-07 & PROG-01: Chấm điểm Quiz ở Backend và cập nhật bậc SRS 1..8 + lịch hẹn ôn kế tiếp.
   */
  async submitQuiz(userId: string, dto: SubmitQuizDto) {
    const wordIds = Array.from(new Set(dto.answers.map((a) => a.wordId)));
    if (wordIds.length !== dto.answers.length) {
      throw new BadRequestException(
        'Danh sách câu trả lời không được chứa từ vựng trùng lặp.',
      );
    }

    if (dto.topicId) {
      const topic = await this.prisma.vocabularyTopic.findFirst({
        where: {
          id: dto.topicId,
          isActive: true,
          category: { isActive: true },
        },
        select: { id: true },
      });
      if (!topic) {
        throw new BadRequestException('Chủ đề từ vựng không hợp lệ.');
      }
    }

    const [words, existingProgresses] = await Promise.all([
      this.prisma.vocabularyWord.findMany({
        where: { id: { in: wordIds }, ...ACTIVE_WORD_WHERE },
      }),
      this.prisma.userWordProgress.findMany({
        where: { userId, wordId: { in: wordIds } },
        select: { wordId: true, srsLevel: true },
      }),
    ]);

    if (words.length !== wordIds.length) {
      throw new BadRequestException(
        'Một hoặc nhiều từ vựng trong bài nộp không hợp lệ.',
      );
    }

    const wordMap = new Map(words.map((w) => [w.id, w]));
    const levelMap = new Map(
      existingProgresses.map((p) => [p.wordId, p.srsLevel]),
    );
    const now = new Date();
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

      const previousSrsLevel = levelMap.get(target.id) ?? 0;
      const transition = computeNextSrsState(previousSrsLevel, isCorrect, now);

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
        previousSrsLevel,
        nextSrsLevel: transition.nextLevel,
        srsLevelNameVi: transition.levelNameVi,
        nextIntervalLabelVi: transition.intervalLabelVi,
        nextReviewAt: transition.nextReviewAt,
        _transition: transition,
      };
    });

    const totalQuestions = dto.answers.length;
    const scorePercent = Number(
      ((correctAnswers / totalQuestions) * 100).toFixed(1),
    );

    const publicResults = results.map(({ _transition: _ignored, ...rest }) => {
      void _ignored;
      return rest;
    });

    const quizAttempt = await this.prisma.$transaction(async (tx) => {
      for (const item of results) {
        const t = item._transition;
        await tx.userWordProgress.upsert({
          where: { userId_wordId: { userId, wordId: item.wordId } },
          create: {
            userId,
            wordId: item.wordId,
            srsLevel: t.nextLevel,
            nextReviewAt: t.nextReviewAt,
            memoryStatus: t.memoryStatus,
            needsReview: t.needsReview,
            correctCount: item.isCorrect ? 1 : 0,
            incorrectCount: item.isCorrect ? 0 : 1,
            lastReviewedAt: now,
          },
          update: {
            srsLevel: t.nextLevel,
            nextReviewAt: t.nextReviewAt,
            memoryStatus: t.memoryStatus,
            needsReview: t.needsReview,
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
          details: publicResults as unknown as Prisma.InputJsonValue,
        },
      });

      await tx.learningActivity.create({
        data: {
          userId,
          moduleType: LearningModuleType.VOCABULARY,
          referenceId: createdQuiz.id,
          score: scorePercent,
          metadata: {
            activityKind: 'QUIZ_SRS',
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
      results: publicResults,
      createdAt: quizAttempt.createdAt,
    };
  }
}

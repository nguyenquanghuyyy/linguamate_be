import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GrammarExerciseType, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeGrammarAnswer } from '../grammar/grammar.service';
import {
  CreateGrammarExerciseDto,
  CreateGrammarLessonDto,
  CreateSampleSentenceDto,
  CreateVocabularyTopicDto,
  CreateVocabularyWordDto,
  UpdateGrammarExerciseDto,
  UpdateGrammarLessonDto,
  UpdateSampleSentenceDto,
  UpdateVocabularyTopicDto,
  UpdateVocabularyWordDto,
} from './dto/admin.dto';

function mapUniqueConflict(err: unknown, message: string): never {
  if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'P2002'
  ) {
    throw new ConflictException(message);
  }
  throw err;
}

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      totalSentences,
      activeSentences,
      totalVocabTopics,
      activeVocabTopics,
      totalVocabWords,
      activeVocabWords,
      totalGrammarLessons,
      activeGrammarLessons,
      totalGrammarExercises,
      activeGrammarExercises,
      totalUsers,
      adminUsers,
    ] = await Promise.all([
      this.prisma.sampleSentence.count(),
      this.prisma.sampleSentence.count({ where: { isActive: true } }),
      this.prisma.vocabularyTopic.count(),
      this.prisma.vocabularyTopic.count({ where: { isActive: true } }),
      this.prisma.vocabularyWord.count(),
      this.prisma.vocabularyWord.count({ where: { isActive: true } }),
      this.prisma.grammarLesson.count(),
      this.prisma.grammarLesson.count({ where: { isActive: true } }),
      this.prisma.grammarExercise.count(),
      this.prisma.grammarExercise.count({ where: { isActive: true } }),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: UserRole.ADMIN } }),
    ]);

    return {
      sentences: { total: totalSentences, active: activeSentences },
      vocabulary: {
        topicsTotal: totalVocabTopics,
        topicsActive: activeVocabTopics,
        wordsTotal: totalVocabWords,
        wordsActive: activeVocabWords,
      },
      grammar: {
        lessonsTotal: totalGrammarLessons,
        lessonsActive: activeGrammarLessons,
        exercisesTotal: totalGrammarExercises,
        exercisesActive: activeGrammarExercises,
      },
      users: {
        total: totalUsers,
        admins: adminUsers,
        learners: totalUsers - adminUsers,
      },
    };
  }

  // ==========================================
  // 1. SAMPLE SENTENCES CRUD
  // ==========================================

  async listAllSentences() {
    const items = await this.prisma.sampleSentence.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { pronunciationAttempts: true } },
      },
    });
    return { items, total: items.length };
  }

  async createSentence(dto: CreateSampleSentenceDto) {
    const code = dto.code.trim().toUpperCase();
    try {
      const sentence = await this.prisma.sampleSentence.create({
        data: {
          code,
          content: dto.content.trim(),
          phoneticIpa: dto.phoneticIpa.trim(),
          vietnameseMeaning: dto.vietnameseMeaning.trim(),
          pronunciationTip: dto.pronunciationTip.trim(),
          focusSounds: dto.focusSounds.trim(),
          topic: dto.topic,
          level: dto.level,
          audioUrl:
            dto.audioUrl?.trim() || `/audio/sentences/${code}.wav`,
          sortOrder: dto.sortOrder ?? 100,
          isActive: dto.isActive ?? true,
        },
      });
      return { sentence };
    } catch (err) {
      mapUniqueConflict(err, `Mã câu mẫu "${code}" đã tồn tại.`);
    }
  }

  async updateSentence(id: string, dto: UpdateSampleSentenceDto) {
    const existing = await this.prisma.sampleSentence.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy câu mẫu cần cập nhật.');
    }

    const trimmedAudioUrl = dto.audioUrl?.trim();
    const sentence = await this.prisma.sampleSentence.update({
      where: { id },
      data: {
        content: dto.content?.trim(),
        phoneticIpa: dto.phoneticIpa?.trim(),
        vietnameseMeaning: dto.vietnameseMeaning?.trim(),
        pronunciationTip: dto.pronunciationTip?.trim(),
        focusSounds: dto.focusSounds?.trim(),
        topic: dto.topic,
        level: dto.level,
        audioUrl:
          trimmedAudioUrl && trimmedAudioUrl.length > 0
            ? trimmedAudioUrl
            : undefined,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    return { sentence };
  }

  async deleteSentence(id: string) {
    const existing = await this.prisma.sampleSentence.findUnique({
      where: { id },
      include: { _count: { select: { pronunciationAttempts: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy câu mẫu cần xóa.');
    }

    if (existing._count.pronunciationAttempts > 0) {
      await this.prisma.sampleSentence.update({
        where: { id },
        data: { isActive: false },
      });
      return {
        action: 'hidden',
        message:
          'Câu mẫu đã có lịch sử luyện tập của học viên nên được chuyển sang trạng thái Ẩn để bảo toàn dữ liệu lịch sử.',
      };
    }

    await this.prisma.sampleSentence.delete({ where: { id } });
    return {
      action: 'deleted',
      message: 'Đã xóa câu mẫu vĩnh viễn thành công.',
    };
  }

  // ==========================================
  // 2. VOCABULARY TOPICS & WORDS CRUD
  // ==========================================

  async getVocabularyCatalog() {
    const [categories, topics, words] = await Promise.all([
      this.prisma.vocabularyCategory.findMany({
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.vocabularyTopic.findMany({
        orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
        include: {
          category: { select: { id: true, code: true, nameVi: true } },
          _count: { select: { words: true } },
        },
      }),
      this.prisma.vocabularyWord.findMany({
        orderBy: [{ topic: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
        include: {
          topic: { select: { id: true, code: true, nameVi: true } },
        },
      }),
    ]);

    return { categories, topics, words };
  }

  async createVocabularyTopic(dto: CreateVocabularyTopicDto) {
    const category = await this.prisma.vocabularyCategory.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category) {
      throw new BadRequestException('Nhóm chủ điểm từ vựng không tồn tại.');
    }

    const code = dto.code.trim().toUpperCase();
    try {
      const topic = await this.prisma.vocabularyTopic.create({
        data: {
          categoryId: dto.categoryId,
          code,
          nameEn: dto.nameEn.trim(),
          nameVi: dto.nameVi.trim(),
          descriptionVi: dto.descriptionVi.trim(),
          level: dto.level,
          sortOrder: dto.sortOrder ?? 100,
          isActive: dto.isActive ?? true,
        },
      });
      return { topic };
    } catch (err) {
      mapUniqueConflict(err, `Mã chủ đề "${code}" đã tồn tại.`);
    }
  }

  async updateVocabularyTopic(id: string, dto: UpdateVocabularyTopicDto) {
    const existing = await this.prisma.vocabularyTopic.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy chủ đề từ vựng.');
    }

    if (dto.categoryId) {
      const category = await this.prisma.vocabularyCategory.findUnique({
        where: { id: dto.categoryId },
        select: { id: true },
      });
      if (!category) {
        throw new BadRequestException('Nhóm chủ điểm từ vựng không tồn tại.');
      }
    }

    const topic = await this.prisma.vocabularyTopic.update({
      where: { id },
      data: {
        categoryId: dto.categoryId,
        nameEn: dto.nameEn?.trim(),
        nameVi: dto.nameVi?.trim(),
        descriptionVi: dto.descriptionVi?.trim(),
        level: dto.level,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    return { topic };
  }

  async deleteVocabularyTopic(id: string) {
    const existing = await this.prisma.vocabularyTopic.findUnique({
      where: { id },
      include: { _count: { select: { words: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy chủ đề từ vựng.');
    }

    if (existing._count.words > 0) {
      await this.prisma.vocabularyTopic.update({
        where: { id },
        data: { isActive: false },
      });
      return {
        action: 'hidden',
        message:
          'Chủ đề đang chứa từ vựng nên được chuyển sang trạng thái Ẩn thay vì xóa cứng.',
      };
    }

    await this.prisma.vocabularyTopic.delete({ where: { id } });
    return { action: 'deleted', message: 'Đã xóa chủ đề từ vựng thành công.' };
  }

  async createVocabularyWord(dto: CreateVocabularyWordDto) {
    const topic = await this.prisma.vocabularyTopic.findUnique({
      where: { id: dto.topicId },
    });
    if (!topic) {
      throw new BadRequestException('Chủ đề từ vựng không tồn tại.');
    }

    const code = dto.code.trim().toUpperCase();
    try {
      const word = await this.prisma.vocabularyWord.create({
        data: {
          topicId: dto.topicId,
          code,
          word: dto.word.trim(),
          phoneticIpa: dto.phoneticIpa.trim(),
          partOfSpeech: dto.partOfSpeech.trim(),
          meaningVi: dto.meaningVi.trim(),
          explanationVi: dto.explanationVi.trim(),
          exampleEn: dto.exampleEn.trim(),
          exampleVi: dto.exampleVi.trim(),
          audioUrl: dto.audioUrl?.trim() || `/audio/vocabulary/${code}.wav`,
          sortOrder: dto.sortOrder ?? 100,
          isActive: dto.isActive ?? true,
        },
      });
      return { word };
    } catch (err) {
      mapUniqueConflict(err, `Mã từ vựng "${code}" đã tồn tại.`);
    }
  }

  async updateVocabularyWord(id: string, dto: UpdateVocabularyWordDto) {
    const existing = await this.prisma.vocabularyWord.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy từ vựng cần cập nhật.');
    }

    if (dto.topicId) {
      const topic = await this.prisma.vocabularyTopic.findUnique({
        where: { id: dto.topicId },
        select: { id: true },
      });
      if (!topic) {
        throw new BadRequestException('Chủ đề từ vựng không tồn tại.');
      }
    }

    const trimmedWordAudioUrl = dto.audioUrl?.trim();
    const word = await this.prisma.vocabularyWord.update({
      where: { id },
      data: {
        topicId: dto.topicId,
        word: dto.word?.trim(),
        phoneticIpa: dto.phoneticIpa?.trim(),
        partOfSpeech: dto.partOfSpeech?.trim(),
        meaningVi: dto.meaningVi?.trim(),
        explanationVi: dto.explanationVi?.trim(),
        exampleEn: dto.exampleEn?.trim(),
        exampleVi: dto.exampleVi?.trim(),
        audioUrl:
          trimmedWordAudioUrl && trimmedWordAudioUrl.length > 0
            ? trimmedWordAudioUrl
            : undefined,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    return { word };
  }

  async deleteVocabularyWord(id: string) {
    const existing = await this.prisma.vocabularyWord.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy từ vựng cần xóa.');
    }

    await this.prisma.vocabularyWord.delete({ where: { id } });
    return { action: 'deleted', message: 'Đã xóa từ vựng thành công.' };
  }

  // ==========================================
  // 3. GRAMMAR LESSONS & EXERCISES CRUD
  // ==========================================

  async getGrammarCatalog() {
    const [groups, lessons, exercises] = await Promise.all([
      this.prisma.grammarGroup.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.grammarLesson.findMany({
        orderBy: [{ group: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
        include: {
          group: { select: { id: true, code: true, nameVi: true } },
          _count: { select: { exercises: true, attempts: true } },
        },
      }),
      this.prisma.grammarExercise.findMany({
        orderBy: [{ lesson: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
        include: {
          lesson: { select: { id: true, code: true, titleVi: true } },
        },
      }),
    ]);

    return { groups, lessons, exercises };
  }

  async createGrammarLesson(dto: CreateGrammarLessonDto) {
    const group = await this.prisma.grammarGroup.findUnique({
      where: { id: dto.groupId },
    });
    if (!group) {
      throw new BadRequestException('Nhóm ngữ pháp không tồn tại.');
    }

    const code = dto.code.trim().toUpperCase();
    try {
      const lesson = await this.prisma.grammarLesson.create({
        data: {
          groupId: dto.groupId,
          code,
          titleEn: dto.titleEn.trim(),
          titleVi: dto.titleVi.trim(),
          level: dto.level,
          summaryVi: dto.summaryVi.trim(),
          formulas: dto.formulas as unknown as Prisma.InputJsonValue,
          usages: dto.usages as unknown as Prisma.InputJsonValue,
          commonMistakes: (dto.commonMistakes ??
            []) as unknown as Prisma.InputJsonValue,
          sortOrder: dto.sortOrder ?? 100,
          isActive: dto.isActive ?? true,
        },
      });
      return { lesson };
    } catch (err) {
      mapUniqueConflict(err, `Mã bài học ngữ pháp "${code}" đã tồn tại.`);
    }
  }

  async updateGrammarLesson(id: string, dto: UpdateGrammarLessonDto) {
    const existing = await this.prisma.grammarLesson.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy bài học ngữ pháp.');
    }

    if (dto.groupId) {
      const group = await this.prisma.grammarGroup.findUnique({
        where: { id: dto.groupId },
        select: { id: true },
      });
      if (!group) {
        throw new BadRequestException('Nhóm ngữ pháp không tồn tại.');
      }
    }

    const lesson = await this.prisma.grammarLesson.update({
      where: { id },
      data: {
        groupId: dto.groupId,
        titleEn: dto.titleEn?.trim(),
        titleVi: dto.titleVi?.trim(),
        level: dto.level,
        summaryVi: dto.summaryVi?.trim(),
        formulas: dto.formulas
          ? (dto.formulas as unknown as Prisma.InputJsonValue)
          : undefined,
        usages: dto.usages
          ? (dto.usages as unknown as Prisma.InputJsonValue)
          : undefined,
        commonMistakes: dto.commonMistakes
          ? (dto.commonMistakes as unknown as Prisma.InputJsonValue)
          : undefined,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    return { lesson };
  }

  async deleteGrammarLesson(id: string) {
    const existing = await this.prisma.grammarLesson.findUnique({
      where: { id },
      include: { _count: { select: { attempts: true } } },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy bài học ngữ pháp.');
    }

    if (existing._count.attempts > 0) {
      await this.prisma.grammarLesson.update({
        where: { id },
        data: { isActive: false },
      });
      return {
        action: 'hidden',
        message:
          'Bài học đã có lịch sử làm bài của học viên nên được chuyển sang trạng thái Ẩn.',
      };
    }

    await this.prisma.grammarLesson.delete({ where: { id } });
    return { action: 'deleted', message: 'Đã xóa bài học ngữ pháp thành công.' };
  }

  async createGrammarExercise(dto: CreateGrammarExerciseDto) {
    const lesson = await this.prisma.grammarLesson.findUnique({
      where: { id: dto.lessonId },
    });
    if (!lesson) {
      throw new BadRequestException('Bài học ngữ pháp không tồn tại.');
    }

    const cleanedOptions = (dto.options ?? [])
      .map((o) => o.trim())
      .filter(Boolean);
    const trimmedCorrect = dto.correctAnswer.trim();

    if (dto.questionType === GrammarExerciseType.MULTIPLE_CHOICE) {
      if (cleanedOptions.length < 2) {
        throw new BadRequestException(
          'Câu hỏi trắc nghiệm phải có ít nhất 2 phương án lựa chọn.',
        );
      }
      const normCorrect = normalizeGrammarAnswer(trimmedCorrect);
      const matchesOption = cleanedOptions.some(
        (opt) => normalizeGrammarAnswer(opt) === normCorrect,
      );
      if (!matchesOption) {
        throw new BadRequestException(
          'Đáp án chuẩn của câu hỏi trắc nghiệm phải khớp với một trong các phương án lựa chọn.',
        );
      }
    }

    const code = dto.code.trim().toUpperCase();
    const accepted =
      dto.acceptedAnswers && dto.acceptedAnswers.length > 0
        ? dto.acceptedAnswers.map((a) => a.trim()).filter(Boolean)
        : [trimmedCorrect];
    const safeAccepted = accepted.length > 0 ? accepted : [trimmedCorrect];

    try {
      const exercise = await this.prisma.grammarExercise.create({
        data: {
          lessonId: dto.lessonId,
          code,
          questionType: dto.questionType,
          promptVi: dto.promptVi.trim(),
          sentenceEn: dto.sentenceEn.trim(),
          options:
            dto.questionType === GrammarExerciseType.MULTIPLE_CHOICE
              ? (cleanedOptions as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          correctAnswer: trimmedCorrect,
          acceptedAnswers: safeAccepted as unknown as Prisma.InputJsonValue,
          explanationVi: dto.explanationVi.trim(),
          relatedRuleVi: dto.relatedRuleVi.trim(),
          extraExampleEn: dto.extraExampleEn.trim(),
          extraExampleVi: dto.extraExampleVi.trim(),
          sortOrder: dto.sortOrder ?? 100,
          isActive: dto.isActive ?? true,
        },
      });
      return { exercise };
    } catch (err) {
      mapUniqueConflict(err, `Mã bài tập "${code}" đã tồn tại.`);
    }
  }

  async updateGrammarExercise(id: string, dto: UpdateGrammarExerciseDto) {
    const existing = await this.prisma.grammarExercise.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy bài tập ngữ pháp.');
    }

    if (dto.lessonId) {
      const lesson = await this.prisma.grammarLesson.findUnique({
        where: { id: dto.lessonId },
        select: { id: true },
      });
      if (!lesson) {
        throw new BadRequestException('Bài học ngữ pháp không tồn tại.');
      }
    }

    const nextType = dto.questionType ?? existing.questionType;
    const nextCorrectAnswer = dto.correctAnswer?.trim() ?? existing.correctAnswer;
    const cleanedOptions =
      dto.options !== undefined
        ? dto.options.map((o) => o.trim()).filter(Boolean)
        : Array.isArray(existing.options)
          ? (existing.options as string[]).map((o) => String(o).trim()).filter(Boolean)
          : [];

    if (nextType === GrammarExerciseType.MULTIPLE_CHOICE) {
      if (cleanedOptions.length < 2) {
        throw new BadRequestException(
          'Câu hỏi trắc nghiệm phải có ít nhất 2 phương án lựa chọn.',
        );
      }
      const normCorrect = normalizeGrammarAnswer(nextCorrectAnswer);
      const matchesOption = cleanedOptions.some(
        (opt) => normalizeGrammarAnswer(opt) === normCorrect,
      );
      if (!matchesOption) {
        throw new BadRequestException(
          'Đáp án chuẩn của câu hỏi trắc nghiệm phải khớp với một trong các phương án lựa chọn.',
        );
      }
    }

    const cleanedAccepted =
      dto.acceptedAnswers !== undefined
        ? dto.acceptedAnswers.map((a) => a.trim()).filter(Boolean)
        : undefined;

    const exercise = await this.prisma.grammarExercise.update({
      where: { id },
      data: {
        lessonId: dto.lessonId,
        questionType: dto.questionType,
        promptVi: dto.promptVi?.trim(),
        sentenceEn: dto.sentenceEn?.trim(),
        options:
          nextType === GrammarExerciseType.MULTIPLE_CHOICE
            ? dto.options !== undefined
              ? (cleanedOptions as unknown as Prisma.InputJsonValue)
              : undefined
            : Prisma.JsonNull,
        correctAnswer: dto.correctAnswer?.trim(),
        acceptedAnswers:
          cleanedAccepted !== undefined
            ? ((cleanedAccepted.length > 0
                ? cleanedAccepted
                : [nextCorrectAnswer]) as unknown as Prisma.InputJsonValue)
            : dto.correctAnswer !== undefined
              ? ([nextCorrectAnswer] as unknown as Prisma.InputJsonValue)
              : undefined,
        explanationVi: dto.explanationVi?.trim(),
        relatedRuleVi: dto.relatedRuleVi?.trim(),
        extraExampleEn: dto.extraExampleEn?.trim(),
        extraExampleVi: dto.extraExampleVi?.trim(),
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    return { exercise };
  }

  async deleteGrammarExercise(id: string) {
    const existing = await this.prisma.grammarExercise.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Không tìm thấy bài tập ngữ pháp.');
    }

    await this.prisma.grammarExercise.delete({ where: { id } });
    return { action: 'deleted', message: 'Đã xóa bài tập ngữ pháp thành công.' };
  }
}

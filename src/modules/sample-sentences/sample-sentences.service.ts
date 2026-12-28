import { Injectable, NotFoundException } from '@nestjs/common';
import { EnglishLevel, Prisma, SentenceTopic } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QuerySampleSentencesDto } from './dto/query-sample-sentences.dto';

const SENTENCE_SELECT = {
  id: true,
  code: true,
  content: true,
  phoneticIpa: true,
  vietnameseMeaning: true,
  pronunciationTip: true,
  focusSounds: true,
  topic: true,
  level: true,
  audioUrl: true,
  sortOrder: true,
} as const;

@Injectable()
export class SampleSentencesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: QuerySampleSentencesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const keyword = query.search?.trim();

    const where: Prisma.SampleSentenceWhereInput = {
      isActive: true,
      ...(query.topic ? { topic: query.topic } : {}),
      ...(query.level ? { level: query.level } : {}),
      ...(keyword
        ? {
            OR: [
              { content: { contains: keyword, mode: 'insensitive' } },
              { vietnameseMeaning: { contains: keyword, mode: 'insensitive' } },
              { code: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.sampleSentence.findMany({
        where,
        select: SENTENCE_SELECT,
        orderBy: [{ sortOrder: 'asc' }, { code: 'asc' }],
        skip,
        take: limit,
      }),
      this.prisma.sampleSentence.count({ where }),
    ]);

    return {
      items,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSummary() {
    const [totalActive, topicGroups, levelGroups] =
      await this.prisma.$transaction([
        this.prisma.sampleSentence.count({ where: { isActive: true } }),
        this.prisma.sampleSentence.groupBy({
          by: ['topic'],
          where: { isActive: true },
          _count: { _all: true },
          orderBy: { topic: 'asc' },
        }),
        this.prisma.sampleSentence.groupBy({
          by: ['level'],
          where: { isActive: true },
          _count: { _all: true },
          orderBy: { level: 'asc' },
        }),
      ]);

    const byTopic: Record<SentenceTopic, number> = {
      DAILY_LIFE: 0,
      WORK_OFFICE: 0,
      TRAVEL_TRANSPORT: 0,
      FOOD_SHOPPING: 0,
      TECHNOLOGY_STUDY: 0,
    };
    for (const row of topicGroups) {
      if (typeof row._count === 'object' && row._count) {
        byTopic[row.topic] = row._count._all ?? 0;
      }
    }

    const byLevel: Record<EnglishLevel, number> = {
      BEGINNER: 0,
      ELEMENTARY: 0,
      INTERMEDIATE: 0,
      UPPER_INTERMEDIATE: 0,
    };
    for (const row of levelGroups) {
      if (typeof row._count === 'object' && row._count) {
        byLevel[row.level] = row._count._all ?? 0;
      }
    }

    return {
      totalActive,
      byTopic,
      byLevel,
    };
  }

  async findOneById(id: string) {
    const sentence = await this.prisma.sampleSentence.findFirst({
      where: {
        id,
        isActive: true,
      },
      select: SENTENCE_SELECT,
    });

    if (!sentence) {
      throw new NotFoundException('Không tìm thấy câu mẫu luyện phát âm.');
    }

    return sentence;
  }
}

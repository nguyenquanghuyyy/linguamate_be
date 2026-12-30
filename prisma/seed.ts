import * as argon2 from 'argon2';
import { Prisma, PrismaClient, UserRole } from '@prisma/client';
import { GRAMMAR_SEED } from './data/grammar.data';
import { SAMPLE_SENTENCES_SEED } from './data/sample-sentences.data';
import { VOCABULARY_SEED } from './data/vocabulary.data';

const prisma = new PrismaClient();

/**
 * Mặc định seed chỉ TẠO MỚI nội dung còn thiếu và KHÔNG ghi đè nội dung đã có,
 * để các chỉnh sửa / ẩn nội dung của Admin không bị khôi phục mỗi lần server khởi động lại.
 * Đặt SEED_OVERWRITE_CONTENT=true khi thực sự muốn đồng bộ lại toàn bộ dữ liệu mẫu từ mã nguồn.
 */
const OVERWRITE_CONTENT = process.env.SEED_OVERWRITE_CONTENT === 'true';

function pickContentUpdate<T extends object>(data: T): T | Record<string, never> {
  return OVERWRITE_CONTENT ? data : {};
}

async function seedSampleSentences() {
  console.log(
    `Seeding ${SAMPLE_SENTENCES_SEED.length} en-US sample sentences...`,
  );

  for (const item of SAMPLE_SENTENCES_SEED) {
    await prisma.sampleSentence.upsert({
      where: { code: item.code },
      update: pickContentUpdate({
        content: item.content,
        phoneticIpa: item.phoneticIpa,
        vietnameseMeaning: item.vietnameseMeaning,
        pronunciationTip: item.pronunciationTip,
        focusSounds: item.focusSounds,
        topic: item.topic,
        level: item.level,
        audioUrl: item.audioUrl,
        sortOrder: item.sortOrder,
        isActive: true,
      }),
      create: {
        code: item.code,
        content: item.content,
        phoneticIpa: item.phoneticIpa,
        vietnameseMeaning: item.vietnameseMeaning,
        pronunciationTip: item.pronunciationTip,
        focusSounds: item.focusSounds,
        topic: item.topic,
        level: item.level,
        audioUrl: item.audioUrl,
        sortOrder: item.sortOrder,
        isActive: true,
      },
    });
  }

  const total = await prisma.sampleSentence.count({ where: { isActive: true } });
  console.log(`Active sample sentences: ${total}`);
}

async function seedVocabulary() {
  console.log('Seeding en-US vocabulary categories, topics and words...');

  for (const cat of VOCABULARY_SEED) {
    const savedCategory = await prisma.vocabularyCategory.upsert({
      where: { code: cat.code },
      update: pickContentUpdate({
        nameEn: cat.nameEn,
        nameVi: cat.nameVi,
        descriptionVi: cat.descriptionVi,
        sortOrder: cat.sortOrder,
        isActive: true,
      }),
      create: {
        code: cat.code,
        nameEn: cat.nameEn,
        nameVi: cat.nameVi,
        descriptionVi: cat.descriptionVi,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });

    for (const topic of cat.topics) {
      const savedTopic = await prisma.vocabularyTopic.upsert({
        where: { code: topic.code },
        update: pickContentUpdate({
          categoryId: savedCategory.id,
          nameEn: topic.nameEn,
          nameVi: topic.nameVi,
          descriptionVi: topic.descriptionVi,
          level: topic.level,
          sortOrder: topic.sortOrder,
          isActive: true,
        }),
        create: {
          categoryId: savedCategory.id,
          code: topic.code,
          nameEn: topic.nameEn,
          nameVi: topic.nameVi,
          descriptionVi: topic.descriptionVi,
          level: topic.level,
          sortOrder: topic.sortOrder,
          isActive: true,
        },
      });

      for (const word of topic.words) {
        const audioUrl = `/audio/vocabulary/${word.code}.wav`;
        await prisma.vocabularyWord.upsert({
          where: { code: word.code },
          update: pickContentUpdate({
            topicId: savedTopic.id,
            word: word.word,
            phoneticIpa: word.phoneticIpa,
            partOfSpeech: word.partOfSpeech,
            meaningVi: word.meaningVi,
            explanationVi: word.explanationVi,
            exampleEn: word.exampleEn,
            exampleVi: word.exampleVi,
            audioUrl,
            sortOrder: word.sortOrder,
            isActive: true,
          }),
          create: {
            topicId: savedTopic.id,
            code: word.code,
            word: word.word,
            phoneticIpa: word.phoneticIpa,
            partOfSpeech: word.partOfSpeech,
            meaningVi: word.meaningVi,
            explanationVi: word.explanationVi,
            exampleEn: word.exampleEn,
            exampleVi: word.exampleVi,
            audioUrl,
            sortOrder: word.sortOrder,
            isActive: true,
          },
        });
      }
    }
  }

  const wordCount = await prisma.vocabularyWord.count({
    where: { isActive: true },
  });
  console.log(`Active vocabulary words: ${wordCount}`);
}

async function seedGrammar() {
  console.log('Seeding grammar groups, lessons and exercises...');

  for (const group of GRAMMAR_SEED) {
    const savedGroup = await prisma.grammarGroup.upsert({
      where: { code: group.code },
      update: pickContentUpdate({
        nameEn: group.nameEn,
        nameVi: group.nameVi,
        descriptionVi: group.descriptionVi,
        sortOrder: group.sortOrder,
        isActive: true,
      }),
      create: {
        code: group.code,
        nameEn: group.nameEn,
        nameVi: group.nameVi,
        descriptionVi: group.descriptionVi,
        sortOrder: group.sortOrder,
        isActive: true,
      },
    });

    for (const lesson of group.lessons) {
      const savedLesson = await prisma.grammarLesson.upsert({
        where: { code: lesson.code },
        update: pickContentUpdate({
          groupId: savedGroup.id,
          titleEn: lesson.titleEn,
          titleVi: lesson.titleVi,
          level: lesson.level,
          summaryVi: lesson.summaryVi,
          formulas: lesson.formulas as unknown as Prisma.InputJsonValue,
          usages: lesson.usages as unknown as Prisma.InputJsonValue,
          commonMistakes:
            lesson.commonMistakes as unknown as Prisma.InputJsonValue,
          sortOrder: lesson.sortOrder,
          isActive: true,
        }),
        create: {
          groupId: savedGroup.id,
          code: lesson.code,
          titleEn: lesson.titleEn,
          titleVi: lesson.titleVi,
          level: lesson.level,
          summaryVi: lesson.summaryVi,
          formulas: lesson.formulas as unknown as Prisma.InputJsonValue,
          usages: lesson.usages as unknown as Prisma.InputJsonValue,
          commonMistakes:
            lesson.commonMistakes as unknown as Prisma.InputJsonValue,
          sortOrder: lesson.sortOrder,
          isActive: true,
        },
      });

      for (const ex of lesson.exercises) {
        await prisma.grammarExercise.upsert({
          where: { code: ex.code },
          update: pickContentUpdate({
            lessonId: savedLesson.id,
            questionType: ex.questionType,
            promptVi: ex.promptVi,
            sentenceEn: ex.sentenceEn,
            options: ex.options
              ? (ex.options as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            correctAnswer: ex.correctAnswer,
            acceptedAnswers:
              ex.acceptedAnswers as unknown as Prisma.InputJsonValue,
            explanationVi: ex.explanationVi,
            relatedRuleVi: ex.relatedRuleVi,
            extraExampleEn: ex.extraExampleEn,
            extraExampleVi: ex.extraExampleVi,
            sortOrder: ex.sortOrder,
            isActive: true,
          }),
          create: {
            lessonId: savedLesson.id,
            code: ex.code,
            questionType: ex.questionType,
            promptVi: ex.promptVi,
            sentenceEn: ex.sentenceEn,
            options: ex.options
              ? (ex.options as unknown as Prisma.InputJsonValue)
              : Prisma.JsonNull,
            correctAnswer: ex.correctAnswer,
            acceptedAnswers:
              ex.acceptedAnswers as unknown as Prisma.InputJsonValue,
            explanationVi: ex.explanationVi,
            relatedRuleVi: ex.relatedRuleVi,
            extraExampleEn: ex.extraExampleEn,
            extraExampleVi: ex.extraExampleVi,
            sortOrder: ex.sortOrder,
            isActive: true,
          },
        });
      }
    }
  }

  const [lessonCount, exerciseCount] = await Promise.all([
    prisma.grammarLesson.count({ where: { isActive: true } }),
    prisma.grammarExercise.count({ where: { isActive: true } }),
  ]);
  console.log(
    `Active grammar lessons: ${lessonCount}, exercises: ${exerciseCount}`,
  );
}

async function seedAdminFromEnv() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD?.trim();
  const fullName =
    process.env.ADMIN_FULL_NAME?.trim() || 'LinguaMate Administrator';

  if (!email || !password) {
    console.log(
      'Skipping admin account seed (set ADMIN_EMAIL and ADMIN_PASSWORD in .env or run npm run admin:promote -- <email>).',
    );
    return;
  }

  if (password.length < 8) {
    throw new Error('ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { email },
    // Đặt lại mật khẩu theo ADMIN_PASSWORD khi nâng quyền: nếu ai đó đã đăng ký trước email này
    // với mật khẩu của họ, họ sẽ KHÔNG chiếm được quyền Admin; đồng thời thu hồi mọi phiên cũ.
    update: {
      role: UserRole.ADMIN,
      fullName,
      passwordHash,
      refreshSessions: {
        updateMany: {
          where: { revokedAt: null },
          data: { revokedAt: new Date() },
        },
      },
    },
    create: {
      email,
      passwordHash,
      fullName,
      role: UserRole.ADMIN,
    },
  });

  console.log(`Admin account ready: ${email}`);
}

async function main() {
  await seedSampleSentences();
  await seedVocabulary();
  await seedGrammar();
  await seedAdminFromEnv();
  console.log('All seeds completed successfully.');
}

main()
  .catch((error) => {
    console.error('Failed to seed database:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

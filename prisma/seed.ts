import { PrismaClient } from '@prisma/client';
import { SAMPLE_SENTENCES_SEED } from './data/sample-sentences.data';
import { VOCABULARY_SEED } from './data/vocabulary.data';

const prisma = new PrismaClient();

async function seedSampleSentences() {
  console.log(
    `Seeding ${SAMPLE_SENTENCES_SEED.length} en-US sample sentences...`,
  );

  for (const item of SAMPLE_SENTENCES_SEED) {
    await prisma.sampleSentence.upsert({
      where: { code: item.code },
      update: {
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
      update: {
        nameEn: cat.nameEn,
        nameVi: cat.nameVi,
        descriptionVi: cat.descriptionVi,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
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
        update: {
          categoryId: savedCategory.id,
          nameEn: topic.nameEn,
          nameVi: topic.nameVi,
          descriptionVi: topic.descriptionVi,
          level: topic.level,
          sortOrder: topic.sortOrder,
          isActive: true,
        },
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
          update: {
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
          },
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

async function main() {
  await seedSampleSentences();
  await seedVocabulary();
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

import { PrismaClient } from '@prisma/client';
import { SAMPLE_SENTENCES_SEED } from './data/sample-sentences.data';

const prisma = new PrismaClient();

async function main() {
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
  console.log(`Seed completed successfully. Active sample sentences: ${total}`);
}

main()
  .catch((error) => {
    console.error('Failed to seed sample sentences:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

import * as fs from 'fs';
import * as path from 'path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Vocabulary Learning & 8-Level SRS Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailA = `e2e-voc-a-${Date.now()}@example.com`;
  const emailB = `e2e-voc-b-${Date.now()}@example.com`;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [emailA, emailB] } },
    });
    await app.close();
  });

  it('ERR-01: blocks unauthenticated access to /api/vocabulary/categories & /srs/summary', async () => {
    await request(app.getHttpServer())
      .get('/api/vocabulary/categories')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/vocabulary/srs/summary')
      .expect(401);
  });

  it('VOC-01..07 + 8-level SRS + DASH-01: verifies catalog, audio, favorites, SRS progression, 80/20 session, quiz grading & user isolation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'Vocab Learner A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);
    const userAId = regA.body.user.id as string;

    await agentB
      .post('/api/auth/register')
      .send({
        fullName: 'Vocab Learner B',
        email: emailB,
        password: 'Password123',
      })
      .expect(201);

    // 1. VOC-01: Categories -> Topics tree
    const catRes = await agentA.get('/api/vocabulary/categories').expect(200);
    expect(catRes.body.summary.totalWords).toBeGreaterThanOrEqual(60);
    expect(catRes.body.categories.length).toBeGreaterThanOrEqual(4);
    const firstTopicId = catRes.body.categories[0].topics[0].id as string;

    // 2. VOC-02 & VOC-03: List words in topic, inspect detail & verify real WAV audio on disk
    const wordsRes = await agentA
      .get(`/api/vocabulary/words?topicId=${firstTopicId}`)
      .expect(200);
    expect(wordsRes.body.items.length).toBeGreaterThanOrEqual(6);

    const word1 = wordsRes.body.items[0] as {
      id: string;
      word: string;
      meaningVi: string;
      audioUrl: string;
    };
    const word2 = wordsRes.body.items[1] as {
      id: string;
      word: string;
      meaningVi: string;
    };

    const detailRes = await agentA
      .get(`/api/vocabulary/words/${word1.id}`)
      .expect(200);
    expect(detailRes.body.word.word).toBe(word1.word);
    expect(detailRes.body.word.progress.srsLevel).toBe(0);

    const audioPath = path.resolve(
      __dirname,
      '../../web/public',
      word1.audioUrl.replace(/^\//, ''),
    );
    expect(fs.existsSync(audioPath)).toBe(true);
    expect(fs.statSync(audioPath).size).toBeGreaterThan(10000);

    // 3. VOC-04: Toggle favorite & verify isolation from User B
    await agentA
      .post(`/api/vocabulary/words/${word1.id}/favorite`)
      .send({ isFavorite: true })
      .expect(200);

    const favA = await agentA
      .get('/api/vocabulary/words?favoritesOnly=true')
      .expect(200);
    expect(favA.body.total).toBe(1);

    const favB = await agentB
      .get('/api/vocabulary/words?favoritesOnly=true')
      .expect(200);
    expect(favB.body.total).toBe(0);

    // 4. VOC-05 & SRS: Promote word1 through Levels 0->1->2, keep word2 at Level 1 (not remembered)
    const fc1 = await agentA
      .post(`/api/vocabulary/words/${word1.id}/flashcard`)
      .send({ remembered: true })
      .expect(200);
    expect(fc1.body.transition.previousLevel).toBe(0);
    expect(fc1.body.transition.nextLevel).toBe(1);
    expect(fc1.body.transition.intervalLabelVi).toBe('2 phút');

    const fc2 = await agentA
      .post(`/api/vocabulary/words/${word1.id}/flashcard`)
      .send({ remembered: true })
      .expect(200);
    expect(fc2.body.transition.previousLevel).toBe(1);
    expect(fc2.body.transition.nextLevel).toBe(2);
    expect(fc2.body.transition.levelNameVi).toBe('Làm quen');
    expect(fc2.body.transition.intervalLabelVi).toBe('15 phút');

    const fcWrong = await agentA
      .post(`/api/vocabulary/words/${word2.id}/flashcard`)
      .send({ remembered: false })
      .expect(200);
    expect(fcWrong.body.transition.nextLevel).toBe(1);
    expect(fcWrong.body.progress.needsReview).toBe(true);

    // Backdate word1's nextReviewAt to simulate 15+ minutes passing -> becomes realtime due
    await prisma.userWordProgress.update({
      where: { userId_wordId: { userId: userAId, wordId: word1.id } },
      data: { nextReviewAt: new Date(Date.now() - 60 * 1000) },
    });

    // Verify 8-level SRS summary reflects Level 1 (1 word) & Level 2 (1 word, 1 due)
    const srsSummary = await agentA
      .get('/api/vocabulary/srs/summary')
      .expect(200);
    expect(srsSummary.body.levels).toHaveLength(8);
    expect(srsSummary.body.levels[0].count).toBe(1);
    expect(srsSummary.body.levels[1].count).toBe(1);
    expect(srsSummary.body.levels[1].dueCount).toBe(1);
    expect(srsSummary.body.dueTotal).toBe(1);

    // Verify 80/20 SRS session puts due word1 FIRST, then fills remaining slots with new words, and supports 0..50 limits
    const srsZero = await agentA
      .get('/api/vocabulary/srs/session?limit=0')
      .expect(200);
    expect(srsZero.body.items).toHaveLength(0);

    await agentA.get('/api/vocabulary/srs/session?limit=51').expect(400);

    const srsSession = await agentA
      .get('/api/vocabulary/srs/session?limit=5')
      .expect(200);
    expect(srsSession.body.items).toHaveLength(5);
    expect(srsSession.body.distractorPool.length).toBeGreaterThanOrEqual(60);
    expect(srsSession.body.items[0].id).toBe(word1.id);
    expect(srsSession.body.stats.dueIncluded).toBe(1);
    expect(srsSession.body.stats.newIncluded).toBe(4);

    // 5. VOC-06: Generate SRS Quiz & submit answers
    const quizGen = await agentA
      .get('/api/vocabulary/quiz?source=SRS&count=4')
      .expect(200);
    expect(quizGen.body.questions).toHaveLength(4);
    expect(quizGen.body.questions[0].correctAnswer).toBeUndefined();

    // Answer word2 right (Level 1 -> Level 2) & word1 wrong (Level 2 -> reset to Level 1)
    const submitRes = await agentA
      .post('/api/vocabulary/quiz/submit')
      .send({
        source: 'SRS',
        answers: [
          {
            wordId: word2.id,
            questionType: 'FILL_BLANK',
            userAnswer: word2.word,
          },
          {
            wordId: word1.id,
            questionType: 'MATCH_MEANING',
            userAnswer: 'wrong_answer',
          },
        ],
      })
      .expect(200);

    expect(submitRes.body.totalQuestions).toBe(2);
    expect(submitRes.body.correctAnswers).toBe(1);
    expect(submitRes.body.scorePercent).toBe(50);
    expect(submitRes.body.results[0]).toMatchObject({
      isCorrect: true,
      previousSrsLevel: 1,
      nextSrsLevel: 2,
      nextIntervalLabelVi: '15 phút',
    });
    expect(submitRes.body.results[1]).toMatchObject({
      isCorrect: false,
      previousSrsLevel: 2,
      nextSrsLevel: 1,
      nextIntervalLabelVi: '2 phút',
    });

    // 6. Verify Dashboard reflects updated Vocabulary SRS stats
    const dashA = await agentA.get('/api/dashboard/overview').expect(200);
    expect(dashA.body.vocabulary.favoriteCount).toBe(1);
    expect(dashA.body.vocabulary.needsReviewCount).toBe(1);
    expect(dashA.body.vocabulary.quizCount).toBe(1);
    expect(dashA.body.vocabulary.avgQuizScore).toBe(50);
  });
});

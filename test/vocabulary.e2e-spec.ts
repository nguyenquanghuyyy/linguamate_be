import * as fs from 'fs';
import * as path from 'path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Vocabulary Learning Integration (e2e)', () => {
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

  it('ERR-01: blocks unauthenticated access to /api/vocabulary/categories', async () => {
    await request(app.getHttpServer())
      .get('/api/vocabulary/categories')
      .expect(401);
  });

  it('VOC-01..07 & DASH-01: verifies categories/topics, word detail & audio files, favorites, flashcards, quiz grading, review list and user isolation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'Vocab Learner A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);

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

    // 4. VOC-05 & VOC-07: Flashcard review (word1 remembered, word2 not remembered -> enters review list)
    await agentA
      .post(`/api/vocabulary/words/${word1.id}/flashcard`)
      .send({ remembered: true })
      .expect(200);
    await agentA
      .post(`/api/vocabulary/words/${word2.id}/flashcard`)
      .send({ remembered: false })
      .expect(200);

    const reviewBeforeQuiz = await agentA
      .get('/api/vocabulary/words?reviewOnly=true')
      .expect(200);
    expect(reviewBeforeQuiz.body.total).toBe(1);
    expect(reviewBeforeQuiz.body.items[0].id).toBe(word2.id);

    // 5. VOC-06: Generate quiz (without correct answer leaked) & submit answers
    const quizGen = await agentA
      .get(`/api/vocabulary/quiz?source=TOPIC&topicId=${firstTopicId}&count=4`)
      .expect(200);
    expect(quizGen.body.questions).toHaveLength(4);
    expect(quizGen.body.questions[0].correctAnswer).toBeUndefined();

    // Answer word2 right so it exits review list, and answer word1 wrong so it enters review list
    const submitRes = await agentA
      .post('/api/vocabulary/quiz/submit')
      .send({
        source: 'TOPIC',
        topicId: firstTopicId,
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

    // 6. Verify Dashboard reflects updated Vocabulary progress
    const dashA = await agentA.get('/api/dashboard/overview').expect(200);
    expect(dashA.body.vocabulary.masteredWords).toBe(1);
    expect(dashA.body.vocabulary.needsReviewCount).toBe(1);
    expect(dashA.body.vocabulary.favoriteCount).toBe(1);
    expect(dashA.body.vocabulary.quizCount).toBe(1);
    expect(dashA.body.vocabulary.avgQuizScore).toBe(50);
  });
});

import * as fs from 'fs';
import * as path from 'path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  GEMINI_PROVIDER,
  type GenerateTextResult,
  type IGeminiProvider,
} from '../src/modules/ai-tutor/providers/gemini.provider';
import {
  AZURE_SPEECH_PROVIDER,
  type AssessPronunciationInput,
  type AzurePronunciationResult,
  type IAzureSpeechProvider,
} from '../src/modules/pronunciation/providers/azure-speech.provider';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Learning History & Dashboard Analytics Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailA = `e2e-hist5-a-${Date.now()}@example.com`;
  const emailB = `e2e-hist5-b-${Date.now()}@example.com`;

  let callCount = 0;
  const mockAzureProvider: IAzureSpeechProvider = {
    assertConfigured: jest.fn(),
    assessPronunciation: jest.fn(
      async (
        input: AssessPronunciationInput,
      ): Promise<AzurePronunciationResult> => {
        callCount += 1;
        const score = callCount === 1 ? 76.0 : 92.0;
        return {
          recognizedText: input.referenceText,
          accuracyScore: score - 2,
          fluencyScore: score,
          completenessScore: 100,
          pronunciationScore: score,
          azureLatencyMs: 250,
          words: [
            {
              word: 'Nice',
              accuracyScore: score,
              errorType: score < 80 ? 'Mispronunciation' : 'None',
              isProblem: score < 80,
              phonemes: [
                { phoneme: 's', accuracyScore: score, isProblem: score < 80 },
              ],
            },
          ],
        };
      },
    ),
  };

  const mockGeminiProvider: IGeminiProvider = {
    assertConfigured: jest.fn(),
    generateText: jest.fn(
      async (): Promise<GenerateTextResult> => ({
        text: '**Tổng quan:** Có thể bạn đang đọc hơi nhẹ âm cuối /s/.',
        model: 'gemini-2.5-flash',
        latencyMs: 180,
      }),
    ),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AZURE_SPEECH_PROVIDER)
      .useValue(mockAzureProvider)
      .overrideProvider(GEMINI_PROVIDER)
      .useValue(mockGeminiProvider)
      .compile();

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

  it('ERR-01: blocks unauthenticated access to history and dashboard endpoints', async () => {
    await request(app.getHttpServer())
      .get('/api/learning-history/pronunciation')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/dashboard/overview')
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/dashboard/progress')
      .expect(401);
  });

  it('PRON-07, PROG-01, DASH-01, DASH-02, ERR-02: verifies history, comparison, real DB stats, isolation between users and period validation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    const regA = await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'History Learner A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);
    const userAId = regA.body.user.id as string;

    await agentB
      .post('/api/auth/register')
      .send({
        fullName: 'History Learner B',
        email: emailB,
        password: 'Password123',
      })
      .expect(201);

    const listRes = await agentA
      .get('/api/sample-sentences?page=1&limit=1')
      .expect(200);
    const sentence = listRes.body.items[0] as { id: string; audioUrl: string };
    const wavBuffer = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../web/public',
        sentence.audioUrl.replace(/^\//, ''),
      ),
    );

    // 1. User A performs 2 attempts on the same sentence (scores: 76.0 and 92.0 -> avg 84.0, best 92.0)
    const a1 = await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'a1.wav',
        contentType: 'audio/wav',
      })
      .expect(201);
    const attempt1Id = a1.body.attempt.id as string;

    await agentA
      .post(`/api/pronunciation/attempts/${attempt1Id}/explain`)
      .expect(200);

    const a2 = await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'a2.wav',
        contentType: 'audio/wav',
      })
      .expect(201);
    const attempt2Id = a2.body.attempt.id as string;

    // 2. Verify PROG-01: 2 LearningActivity rows created for User A
    const activityCount = await prisma.learningActivity.count({
      where: { userId: userAId, moduleType: 'PRONUNCIATION' },
    });
    expect(activityCount).toBe(2);

    // 3. Verify PRON-07 list & detail for User A
    const histA = await agentA
      .get('/api/learning-history/pronunciation?period=TODAY')
      .expect(200);
    expect(histA.body.meta.total).toBe(2);
    expect(histA.body.items[0].id).toBe(attempt2Id);
    expect(histA.body.items[1].id).toBe(attempt1Id);
    expect(histA.body.items[1].aiExplanation.status).toBe('COMPLETED');

    const detailA = await agentA
      .get(`/api/learning-history/pronunciation/${attempt2Id}`)
      .expect(200);
    expect(detailA.body.attempt.scores.pronunciationScore).toBe(92);
    expect(detailA.body.sameSentenceComparison).toHaveLength(2);

    // 4. ERR-02: User B sees 0 items in own history and gets 403 trying to open User A's history detail
    const histB = await agentB
      .get('/api/learning-history/pronunciation')
      .expect(200);
    expect(histB.body.meta.total).toBe(0);

    await agentB
      .get(`/api/learning-history/pronunciation/${attempt1Id}`)
      .expect(403);

    // 5. DASH-01: Verify exact stats calculated from real DB for User A vs User B
    const overviewA = await agentA.get('/api/dashboard/overview').expect(200);
    expect(overviewA.body.pronunciation.totalAttempts).toBe(2);
    expect(overviewA.body.pronunciation.attemptsToday).toBe(2);
    expect(overviewA.body.pronunciation.uniqueSentencesPracticed).toBe(1);
    expect(overviewA.body.pronunciation.bestPronunciationScore).toBe(92);
    expect(overviewA.body.pronunciation.averageScores.pronunciation).toBe(84);
    expect(overviewA.body.pronunciation.streakDays).toBe(1);
    expect(overviewA.body.recentActivities).toHaveLength(2);

    const overviewB = await agentB.get('/api/dashboard/overview').expect(200);
    expect(overviewB.body.pronunciation.totalAttempts).toBe(0);
    expect(overviewB.body.pronunciation.averageScores).toBeNull();

    // 6. DASH-02: Verify progress by day/week/month & invalid period 400
    const progDay = await agentA
      .get('/api/dashboard/progress?period=day')
      .expect(200);
    expect(progDay.body.buckets).toHaveLength(7);
    expect(progDay.body.totalAttemptsInPeriod).toBe(2);
    expect(progDay.body.avgPronunciationInPeriod).toBe(84);

    const progWeek = await agentA
      .get('/api/dashboard/progress?period=week')
      .expect(200);
    expect(progWeek.body.buckets).toHaveLength(8);
    expect(progWeek.body.totalAttemptsInPeriod).toBe(2);

    const progMonth = await agentA
      .get('/api/dashboard/progress?period=month')
      .expect(200);
    expect(progMonth.body.buckets).toHaveLength(6);
    expect(progMonth.body.totalAttemptsInPeriod).toBe(2);

    await agentA.get('/api/dashboard/progress?period=year').expect(400);
  });
});

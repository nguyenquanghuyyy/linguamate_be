import * as fs from 'fs';
import * as path from 'path';
import {
  HttpException,
  HttpStatus,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  AZURE_SPEECH_PROVIDER,
  type AssessPronunciationInput,
  type AzurePronunciationResult,
  type IAzureSpeechProvider,
} from '../src/modules/pronunciation/providers/azure-speech.provider';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Pronunciation Assessment Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailA = `e2e-pron3-a-${Date.now()}@example.com`;
  const emailB = `e2e-pron3-b-${Date.now()}@example.com`;

  const mockAzureProvider: IAzureSpeechProvider = {
    assertConfigured: jest.fn(),
    assessPronunciation: jest.fn(
      async (
        input: AssessPronunciationInput,
      ): Promise<AzurePronunciationResult> => {
        // Xác minh Backend thực sự gửi WAV PCM 16 kHz Mono tới Azure
        expect(input.wavBuffer.subarray(0, 4).toString('ascii')).toBe('RIFF');
        expect(input.wavBuffer.readUInt16LE(22)).toBe(1); // Mono
        expect(input.wavBuffer.readUInt32LE(24)).toBe(16000); // 16 kHz

        return {
          recognizedText: input.referenceText,
          accuracyScore: 86.5,
          fluencyScore: 90.0,
          completenessScore: 100.0,
          pronunciationScore: 89.2,
          azureLatencyMs: 420,
          words: [
            {
              word: 'Nice',
              accuracyScore: 94,
              errorType: 'None',
              isProblem: false,
              phonemes: [{ phoneme: 'n', accuracyScore: 95, isProblem: false }],
            },
            {
              word: 'this',
              accuracyScore: 68,
              errorType: 'Mispronunciation',
              isProblem: true,
              phonemes: [{ phoneme: 'ð', accuracyScore: 55, isProblem: true }],
            },
          ],
        };
      },
    ),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AZURE_SPEECH_PROVIDER)
      .useValue(mockAzureProvider)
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

  it('ERR-01: blocks unauthenticated POST /api/pronunciation/assess', async () => {
    await request(app.getHttpServer())
      .post('/api/pronunciation/assess')
      .expect(401);
  });

  it('PRON-03, PRON-04, PRON-06, ERR-02, ERR-04, ERR-07: normalizes audio, saves Azure scores immediately in DB, enforces ownership and daily quota', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'Pronunciation User A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);

    await agentB
      .post('/api/auth/register')
      .send({
        fullName: 'Pronunciation User B',
        email: emailB,
        password: 'Password123',
      })
      .expect(201);

    const listRes = await agentA
      .get('/api/sample-sentences?page=1&limit=1')
      .expect(200);
    const sentence = listRes.body.items[0] as { id: string; audioUrl: string };

    // 1. ERR-04: Disguised invalid audio rejected with 400 without consuming quota
    await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', Buffer.from('NOT_VALID_AUDIO_DATA'), {
        filename: 'fake.webm',
        contentType: 'audio/webm',
      })
      .expect(400);

    const quotaBefore = await agentA
      .get('/api/pronunciation/quota')
      .expect(200);
    expect(quotaBefore.body.quota.pronunciationUsed).toBe(0);

    // 2. Valid WAV sample upload -> FFmpeg normalization -> Azure -> Immediate DB save
    const sampleWavPath = path.resolve(
      __dirname,
      '../../web/public',
      sentence.audioUrl.replace(/^\//, ''),
    );
    const wavBuffer = fs.readFileSync(sampleWavPath);

    const assess1 = await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'recording.wav',
        contentType: 'audio/wav',
      })
      .expect(201);

    const attemptId = assess1.body.attempt.id as string;
    expect(assess1.body.attempt.scores.pronunciationScore).toBe(89.2);
    expect(assess1.body.attempt.scores.accuracyScore).toBe(86.5);
    expect(assess1.body.attempt.problemWords).toHaveLength(1);
    expect(assess1.body.attempt.aiExplanation.status).toBe('PENDING');
    expect(assess1.body.quota.pronunciationUsed).toBe(1);

    // Xác minh bản ghi thực sự đã được lưu ngay trong PostgreSQL
    const dbRecord = await prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
    });
    expect(dbRecord).not.toBeNull();
    expect(dbRecord?.pronunciationScore).toBe(89.2);
    expect(dbRecord?.aiExplanationStatus).toBe('PENDING');

    // 3. ERR-02: User B cannot read User A's attempt
    await agentB.get(`/api/pronunciation/attempts/${attemptId}`).expect(403);
    await agentA.get(`/api/pronunciation/attempts/${attemptId}`).expect(200);

    // 4. Advance User A's today usage to (limit - 1) and verify final allowed slot + ERR-07 429 block
    const currentLimit = assess1.body.quota.pronunciationLimit as number;
    const usageDate = assess1.body.quota.usageDate as string;
    await prisma.dailyUsageQuota.update({
      where: {
        userId_usageDate: {
          userId: dbRecord!.userId,
          usageDate,
        },
      },
      data: {
        pronunciationCount: currentLimit - 1,
      },
    });

    const lastAllowed = await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'recording2.wav',
        contentType: 'audio/wav',
      })
      .expect(201);
    expect(lastAllowed.body.quota.pronunciationRemaining).toBe(0);

    // 5. ERR-07: Next attempt blocked by Backend daily quota with 429
    const overLimit = await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'recording3.wav',
        contentType: 'audio/wav',
      })
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    expect(overLimit.body.statusCode).toBe(429);
    expect(HttpException).toBeDefined();
  });
});

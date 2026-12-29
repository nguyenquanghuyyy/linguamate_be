import * as fs from 'fs';
import * as path from 'path';
import {
  GatewayTimeoutException,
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

describe('Pronunciation Assessment & Gemini Explanation Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailA = `e2e-pron34-a-${Date.now()}@example.com`;
  const emailB = `e2e-pron34-b-${Date.now()}@example.com`;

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

  const mockGeminiGenerate = jest.fn<Promise<GenerateTextResult>, unknown[]>();
  const mockGeminiProvider: IGeminiProvider = {
    assertConfigured: jest.fn(),
    generateText: mockGeminiGenerate,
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

  it('ERR-01: blocks unauthenticated POST /api/pronunciation/assess', async () => {
    await request(app.getHttpServer())
      .post('/api/pronunciation/assess')
      .expect(401);
  });

  it('Phase 3 & 4 full flow: Azure save -> Gemini failure keeps Azure score -> Retry updates SAME record -> Quota enforcement', async () => {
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
    expect(assess1.body.attempt.aiExplanation.status).toBe('PENDING');

    const dbAfterAzure = await prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
    });
    expect(dbAfterAzure).not.toBeNull();
    const userAId = dbAfterAzure!.userId;

    // 3. ERR-02: User B cannot read or trigger Gemini explain on User A's attempt
    await agentB.get(`/api/pronunciation/attempts/${attemptId}`).expect(403);
    await agentB
      .post(`/api/pronunciation/attempts/${attemptId}/explain`)
      .expect(403);

    // 4. ERR-08: Gemini timeout -> Azure score MUST remain intact in DB, status FAILED, Gemini quota refunded
    mockGeminiGenerate.mockRejectedValueOnce(
      new GatewayTimeoutException('Gemini timeout'),
    );
    await agentA
      .post(`/api/pronunciation/attempts/${attemptId}/explain`)
      .expect(504);

    const dbAfterTimeout = await prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
    });
    expect(dbAfterTimeout?.pronunciationScore).toBe(89.2);
    expect(dbAfterTimeout?.aiExplanationStatus).toBe('FAILED');
    expect(dbAfterTimeout?.aiErrorMessage).toBeTruthy();

    const quotaAfterTimeout = await agentA
      .get('/api/pronunciation/quota')
      .expect(200);
    expect(quotaAfterTimeout.body.quota.geminiUsed).toBe(0);

    // 5. ERR-09: Gemini 429 Quota exhausted -> Azure score STILL intact
    mockGeminiGenerate.mockRejectedValueOnce(
      new HttpException('Gemini quota exhausted', HttpStatus.TOO_MANY_REQUESTS),
    );
    await agentA
      .post(`/api/pronunciation/attempts/${attemptId}/explain`)
      .expect(429);

    const dbAfterGemini429 = await prisma.pronunciationAttempt.findUnique({
      where: { id: attemptId },
    });
    expect(dbAfterGemini429?.pronunciationScore).toBe(89.2);
    expect(dbAfterGemini429?.aiExplanationStatus).toBe('FAILED');

    // 6. Retry Gemini on the SAME record -> succeeds, updates existing row, NO duplicate DB rows!
    const countBeforeRetry = await prisma.pronunciationAttempt.count({
      where: { userId: userAId },
    });
    mockGeminiGenerate.mockResolvedValueOnce({
      text: '**Tổng quan:** Bạn đạt 89.2 điểm.\n- **Từ / âm cần chú ý:** Với từ "this" (68đ), có thể bạn đang đặt lưỡi hơi lùi vào trong cho âm /ð/.',
      model: 'gemini-2.5-flash',
      latencyMs: 320,
    });

    const explainOk = await agentA
      .post(`/api/pronunciation/attempts/${attemptId}/explain`)
      .expect(200);

    expect(explainOk.body.cached).toBe(false);
    expect(explainOk.body.attempt.id).toBe(attemptId);
    expect(explainOk.body.attempt.aiExplanation.status).toBe('COMPLETED');
    expect(explainOk.body.attempt.aiExplanation.contentVi).toContain(
      'có thể bạn đang',
    );
    expect(explainOk.body.quota.geminiUsed).toBe(1);

    const countAfterRetry = await prisma.pronunciationAttempt.count({
      where: { userId: userAId },
    });
    expect(countAfterRetry).toBe(countBeforeRetry);

    // 7. Calling /explain again returns cached explanation without burning extra Gemini quota
    const explainCached = await agentA
      .post(`/api/pronunciation/attempts/${attemptId}/explain`)
      .expect(200);
    expect(explainCached.body.cached).toBe(true);
    expect(explainCached.body.quota.geminiUsed).toBe(1);

    // 8. ERR-07: Test daily pronunciation & daily Gemini limits enforced at Backend (429)
    const pronLimit = assess1.body.quota.pronunciationLimit as number;
    const geminiLimit = assess1.body.quota.geminiLimit as number;
    const usageDate = assess1.body.quota.usageDate as string;

    await prisma.dailyUsageQuota.update({
      where: { userId_usageDate: { userId: userAId, usageDate } },
      data: {
        pronunciationCount: pronLimit - 1,
        geminiExplanationCount: geminiLimit,
      },
    });

    // Final allowed Azure assessment succeeds -> creates 2nd attempt
    const assess2 = await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'recording2.wav',
        contentType: 'audio/wav',
      })
      .expect(201);
    expect(assess2.body.quota.pronunciationRemaining).toBe(0);

    // Next Azure assessment blocked with 429
    await agentA
      .post('/api/pronunciation/assess')
      .field('sentenceId', sentence.id)
      .attach('audio', wavBuffer, {
        filename: 'recording3.wav',
        contentType: 'audio/wav',
      })
      .expect(HttpStatus.TOO_MANY_REQUESTS);

    // Gemini explanation on 2nd attempt blocked with 429 because daily Gemini quota is full
    const attempt2Id = assess2.body.attempt.id as string;
    await agentA
      .post(`/api/pronunciation/attempts/${attempt2Id}/explain`)
      .expect(HttpStatus.TOO_MANY_REQUESTS);
  });
});

import * as fs from 'fs';
import * as path from 'path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import {
  GEMINI_PROVIDER,
  type IGeminiProvider,
} from '../src/modules/ai-tutor/providers/gemini.provider';
import {
  GEMINI_LIVE_PROVIDER,
  type IGeminiLiveProvider,
  wrapPcm16ToWav,
} from '../src/modules/voice-conversation/providers/gemini-live.provider';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Phase 8: AI Tutor (AI-01) & Voice Conversation Live API (CONV-01..06) (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailA = `e2e-p8-a-${Date.now()}@example.com`;
  const emailB = `e2e-p8-b-${Date.now()}@example.com`;

  const mockGeminiProvider: IGeminiProvider = {
    assertConfigured: () => {},
    generateText: jest.fn(async ({ userPrompt }) => {
      if (userPrompt.includes('Câu người học vừa nói')) {
        return {
          text: JSON.stringify({
            naturalExpressionEn:
              'Could I get a medium iced latte with oat milk, please?',
            explanationVi:
              'Dùng "Could I get ... please?" nghe tự nhiên và lịch sự hơn trong quán cà phê Mỹ.',
            alternativesEn: [
              'Can I have a medium iced latte, please?',
              'I would like a medium oat milk latte.',
            ],
          }),
          model: 'gemini-3.5-flash-lite',
          latencyMs: 120,
        };
      }
      return {
        text: '**Giải đáp trọng tâm:** Từ "schedule" dùng cho lịch trình có giờ giấc cụ thể.\n- **Ví dụ thực tế (en-US):** Check my schedule. (Kiểm tra lịch của tôi.)',
        model: 'gemini-3.5-flash-lite',
        latencyMs: 150,
      };
    }),
  };

  const mockGeminiLiveProvider: IGeminiLiveProvider = {
    assertConfigured: () => {},
    openSession: jest.fn(async () => {}),
    sendAudioTurn: jest.fn(async () => ({
      userTranscript: 'I want one iced coffee please.',
      assistantTranscript:
        'Sure thing! What size would you like for your iced coffee?',
      assistantWavBuffer: wrapPcm16ToWav(Buffer.alloc(4800, 2), 24000),
      latencyMs: 320,
    })),
    closeSession: jest.fn(),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(GEMINI_PROVIDER)
      .useValue(mockGeminiProvider)
      .overrideProvider(GEMINI_LIVE_PROVIDER)
      .useValue(mockGeminiLiveProvider)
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

  it('ERR-01: blocks unauthenticated access to /api/ai-tutor and /api/voice-conversation', async () => {
    await request(app.getHttpServer()).get('/api/ai-tutor/threads').expect(401);
    await request(app.getHttpServer())
      .get('/api/voice-conversation/scenarios')
      .expect(401);
  });

  it('AI-01, CONV-01..06, PROG-01 & DASH-01: verifies AI Tutor Q&A, Live Voice session lifecycle, expression coaching, user isolation & 4-module Dashboard', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'Phase 8 Learner A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);

    await agentB
      .post('/api/auth/register')
      .send({
        fullName: 'Phase 8 Learner B',
        email: emailB,
        password: 'Password123',
      })
      .expect(201);

    // 1. AI-01: Ask AI Tutor a question -> creates thread + follow-up + blocks User B (403)
    const ask1 = await agentA
      .post('/api/ai-tutor/ask')
      .send({
        category: 'VOCABULARY',
        question: 'Khi nào dùng từ schedule trong tiếng Anh Mỹ?',
      })
      .expect(200);
    const threadId = ask1.body.thread.id as string;
    expect(ask1.body.assistantMessage.content).toContain('schedule');

    await agentA
      .post('/api/ai-tutor/ask')
      .send({
        threadId,
        category: 'VOCABULARY',
        question: 'Cho thêm 1 ví dụ trong công việc?',
      })
      .expect(200);

    const threadDetail = await agentA
      .get(`/api/ai-tutor/threads/${threadId}`)
      .expect(200);
    expect(threadDetail.body.thread.messages).toHaveLength(4);

    // ERR-02: User B cannot read or delete User A's AI Tutor thread
    await agentB.get(`/api/ai-tutor/threads/${threadId}`).expect(403);
    await agentB.delete(`/api/ai-tutor/threads/${threadId}`).expect(403);

    // 2. CONV-01 & CONV-02: List scenarios & start a Live Voice Conversation session
    const scenRes = await agentA
      .get('/api/voice-conversation/scenarios')
      .expect(200);
    expect(scenRes.body.scenarios.length).toBeGreaterThanOrEqual(6);

    const startRes = await agentA
      .post('/api/voice-conversation/sessions')
      .send({
        scenarioCode: 'SCEN-DAILY-COFFEE',
        level: 'BEGINNER',
      })
      .expect(201);
    const sessionId = startRes.body.session.id as string;
    expect(startRes.body.session.status).toBe('ACTIVE');
    expect(startRes.body.session.messages).toHaveLength(1);

    // 3. CONV-03: Send real WAV voice turn -> FFmpeg 16kHz PCM -> Live API -> returns AI WAV + transcripts
    const sampleWavPath = path.resolve(
      __dirname,
      '../../web/public/audio/sentences/SENT-001.wav',
    );
    const sampleWavBuffer = fs.existsSync(sampleWavPath)
      ? fs.readFileSync(sampleWavPath)
      : wrapPcm16ToWav(Buffer.alloc(16000, 1), 16000);

    const turnRes = await agentA
      .post(`/api/voice-conversation/sessions/${sessionId}/voice-turn`)
      .attach('audio', sampleWavBuffer, 'turn.wav')
      .expect(200);

    expect(turnRes.body.userMessage.transcript).toBe(
      'I want one iced coffee please.',
    );
    expect(turnRes.body.assistantMessage.transcript).toContain('What size');
    expect(turnRes.body.assistantAudioDataUrl).toMatch(
      /^data:audio\/wav;base64,/,
    );
    expect(turnRes.body.turnCount).toBe(1);
    const userMessageId = turnRes.body.userMessage.id as string;

    // 4. CONV-04: Request natural expression coaching & verify caching on 2nd request
    const sug1 = await agentA
      .post(`/api/voice-conversation/sessions/${sessionId}/suggest`)
      .send({ messageId: userMessageId })
      .expect(200);
    expect(sug1.body.cached).toBe(false);
    expect(sug1.body.suggestion.naturalExpressionEn).toContain('Could I get');

    const sug2 = await agentA
      .post(`/api/voice-conversation/sessions/${sessionId}/suggest`)
      .send({ messageId: userMessageId })
      .expect(200);
    expect(sug2.body.cached).toBe(true);

    // 5. ERR-02: User B blocked from viewing or ending User A's voice session
    await agentB
      .get(`/api/voice-conversation/sessions/${sessionId}`)
      .expect(403);
    await agentB
      .post(`/api/voice-conversation/sessions/${sessionId}/end`)
      .expect(403);

    // 6. CONV-05 & CONV-06: End session, verify history transcript & DASH-01 4-module stats
    const endRes = await agentA
      .post(`/api/voice-conversation/sessions/${sessionId}/end`)
      .expect(200);
    expect(endRes.body.session.status).toBe('ENDED');
    expect(endRes.body.session.summaryVi).toContain('1 lượt');

    const histList = await agentA
      .get('/api/voice-conversation/sessions')
      .expect(200);
    expect(histList.body.items).toHaveLength(1);

    const dashA = await agentA.get('/api/dashboard/overview').expect(200);
    expect(dashA.body.voiceConversation).toMatchObject({
      totalSessions: 1,
      completedSessions: 1,
      totalTurns: 1,
    });
  });
});

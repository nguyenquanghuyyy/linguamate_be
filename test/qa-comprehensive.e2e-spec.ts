import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ConversationSessionStatus,
  LearningModuleType,
  MessageRole,
  UserRole,
} from '@prisma/client';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Comprehensive QA Test Matrix (TC-AUTH, TC-VOC, TC-GRAM, TC-CONV, TC-AI, TC-VAL, TC-SEC, TC-PERF)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const ts = Date.now();
  const emailA = `qa-a-${ts}@example.com`;
  const emailB = `qa-b-${ts}@example.com`;
  const emailAdmin = `qa-admin-${ts}@example.com`;
  const password = 'Password123';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(helmet());
    app.use(cookieParser());
    app.enableCors({
      origin: ['http://localhost:3000'],
      credentials: true,
    });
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
      where: { email: { in: [emailA, emailB, emailAdmin] } },
    });
    await app.close();
  });

  it('TC-SEC-01, TC-SEC-02, TC-SEC-03: Helmet headers, CORS rejection & HttpOnly/SameSite cookies', async () => {
    // TC-SEC-03: Helmet security headers on /api/health
    const health = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-powered-by']).toBeUndefined();

    // TC-SEC-02: Disallowed CORS origin gets no Access-Control-Allow-Origin
    const evilCors = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'https://evil-site.example')
      .expect(200);
    expect(evilCors.headers['access-control-allow-origin']).toBeUndefined();

    // Allowed CORS origin gets proper header
    const okCors = await request(app.getHttpServer())
      .get('/api/health')
      .set('Origin', 'http://localhost:3000')
      .expect(200);
    expect(okCors.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );

    // TC-SEC-01: Register sets HttpOnly + SameSite=Lax cookies
    const reg = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ fullName: 'QA User A', email: emailA, password })
      .expect(201);

    const setCookies = reg.headers['set-cookie'] as unknown as string[];
    expect(Array.isArray(setCookies)).toBe(true);
    const accessCookie = setCookies.find((c) => c.startsWith('access_token='));
    const refreshCookie = setCookies.find((c) =>
      c.startsWith('refresh_token='),
    );
    expect(accessCookie).toContain('HttpOnly');
    expect(accessCookie).toContain('SameSite=Lax');
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('SameSite=Lax');
  });

  it('TC-AUTH-02, TC-AUTH-03, TC-AUTH-05, TC-AUTH-08, TC-AUTH-11, TC-SEC-04, TC-SEC-05, TC-PERF-04: Auth edge, concurrency, mass-assignment, JWT tampering & session cleanup', async () => {
    // TC-AUTH-02: Case-insensitive duplicate email -> 409
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: emailA.toUpperCase(), password })
      .expect(409);

    // TC-AUTH-03: Weak password & invalid email -> 400
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'not-an-email', password: '123' })
      .expect(400);

    // TC-AUTH-05: Unknown email & wrong password return identical generic 401 message
    const wrongPass = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: emailA, password: 'WrongPassword1' })
      .expect(401);
    const unknownEmail = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: `nobody-${ts}@example.com`, password: 'WrongPassword1' })
      .expect(401);
    expect(wrongPass.body.message).toBe(unknownEmail.body.message);

    // Login as User A to get real cookies
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: emailA, password })
      .expect(200);
    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const accessToken = cookies
      .find((c) => c.startsWith('access_token='))!
      .split(';')[0]
      .split('=')[1];
    const refreshToken = cookies
      .find((c) => c.startsWith('refresh_token='))!
      .split(';')[0]
      .split('=')[1];

    // TC-AUTH-11: Mass assignment attempt -> 400 & role unchanged
    await request(app.getHttpServer())
      .patch('/api/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ fullName: 'Hacker', role: 'ADMIN' })
      .expect(400);
    const meAfter = await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meAfter.body.user.role).toBe(UserRole.LEARNER);

    // TC-SEC-04: Tampered JWT payload rejected with 401
    const parts = accessToken.split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({ sub: meAfter.body.user.id, role: 'ADMIN', type: 'access' }),
    ).toString('base64url');
    const forgedToken = `${parts[0]}.${forgedPayload}.${parts[2]}`;
    await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${forgedToken}`)
      .expect(401);

    // TC-SEC-05: Using refresh_token as Bearer access_token rejected with 401
    await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${refreshToken}`)
      .expect(401);

    // TC-AUTH-08: 2 concurrent refresh requests with same refresh_token -> exactly 1 succeeds (200), 1 fails (401)
    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', [`refresh_token=${refreshToken}`]),
      request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', [`refresh_token=${refreshToken}`]),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 401]);

    // TC-PERF-04: Expired refresh sessions are auto-cleaned on next login
    const userA = await prisma.user.findUniqueOrThrow({
      where: { email: emailA },
    });
    await prisma.refreshSession.create({
      data: {
        userId: userA.id,
        tokenHash: `expired-hash-${ts}`,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: emailA, password })
      .expect(200);
    const expiredLeft = await prisma.refreshSession.findUnique({
      where: { tokenHash: `expired-hash-${ts}` },
    });
    expect(expiredLeft).toBeNull();
  });

  it('TC-VOC-02, TC-VOC-05, TC-VOC-07, TC-VAL-02, TC-VAL-03, TC-VAL-07: Vocab combined filters, SRS limit bounds, quiz manipulation, XSS/SQLi safety', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/login').send({ email: emailA, password }).expect(200);

    // TC-VOC-05: limit=0 returns empty valid list; limit=51 or -1 -> 400
    const srs0 = await agent.get('/api/vocabulary/srs/session?limit=0').expect(200);
    expect(srs0.body.items).toEqual([]);
    await agent.get('/api/vocabulary/srs/session?limit=51').expect(400);
    await agent.get('/api/vocabulary/srs/session?limit=-1').expect(400);

    // TC-VAL-07: Invalid query param types -> 400
    await agent.get('/api/vocabulary/srs/session?limit=abc').expect(400);
    await agent.get('/api/vocabulary/words?srsLevel=99').expect(400);

    // TC-VAL-03: SQL Injection payload in search returns safely with 0 rows
    const sqliPron = await agent
      .get("/api/sample-sentences?search=' OR '1'='1' --")
      .expect(200);
    expect(sqliPron.body.items).toEqual([]);
    const sqliVoc = await agent
      .get("/api/vocabulary/words?search=' OR '1'='1' --")
      .expect(200);
    expect(sqliVoc.body.items).toEqual([]);

    // TC-VOC-02: Combined favoritesOnly + reviewOnly filter does not overwrite
    const wordsRes = await agent.get('/api/vocabulary/words').expect(200);
    const w1 = wordsRes.body.items[0].id as string;
    const w2 = wordsRes.body.items[1].id as string;
    // w1: favorite + NOT needsReview (remembered -> level 1, nextReviewAt = +2 min)
    await agent
      .post(`/api/vocabulary/words/${w1}/favorite`)
      .send({ isFavorite: true })
      .expect(200);
    await agent
      .post(`/api/vocabulary/words/${w1}/flashcard`)
      .send({ remembered: true })
      .expect(200);
    // w2: favorite + needsReview (forgotten -> needsReview = true)
    await agent
      .post(`/api/vocabulary/words/${w2}/favorite`)
      .send({ isFavorite: true })
      .expect(200);
    await agent
      .post(`/api/vocabulary/words/${w2}/flashcard`)
      .send({ remembered: false })
      .expect(200);

    const combined = await agent
      .get('/api/vocabulary/words?favoritesOnly=true&reviewOnly=true')
      .expect(200);
    const ids = combined.body.items.map((x: { id: string }) => x.id);
    expect(ids).toContain(w2);
    expect(ids).not.toContain(w1);

    // TC-VOC-07: Duplicate wordId & fake topicId rejected with 400
    await agent
      .post('/api/vocabulary/quiz/submit')
      .send({
        answers: [
          { wordId: w1, questionType: 'FILL_BLANK', userAnswer: 'test' },
          { wordId: w1, questionType: 'FILL_BLANK', userAnswer: 'test' },
        ],
      })
      .expect(400);
    await agent
      .post('/api/vocabulary/quiz/submit')
      .send({
        topicId: 'non-existent-topic-id',
        answers: [{ wordId: w1, questionType: 'FILL_BLANK', userAnswer: 'test' }],
      })
      .expect(400);

    // TC-VAL-02: XSS payload stored as plain string (never crashes/executes)
    const xssRes = await agent
      .patch('/api/users/me')
      .send({ learningGoal: '<script>alert(1)</script>' })
      .expect(200);
    expect(xssRes.body.user.learningGoal).toBe('<script>alert(1)</script>');
  });

  it('TC-VOC-08, TC-GRAM-03, TC-GRAM-04, TC-VAL-04, TC-VAL-05: Hidden parent hierarchy & Grammar/Admin edge cases', async () => {
    const adminAgent = request.agent(app.getHttpServer());
    const learnerAgent = request.agent(app.getHttpServer());

    await adminAgent
      .post('/api/auth/register')
      .send({ fullName: 'QA Admin', email: emailAdmin, password })
      .expect(201);
    await prisma.user.update({
      where: { email: emailAdmin },
      data: { role: UserRole.ADMIN },
    });

    await learnerAgent
      .post('/api/auth/register')
      .send({ fullName: 'QA Learner B', email: emailB, password })
      .expect(201);

    // TC-VOC-08: Hide VocabularyTopic -> its word returns 404 to learner
    const sampleWord = await prisma.vocabularyWord.findFirstOrThrow({
      where: { isActive: true, topic: { isActive: true } },
      select: { id: true, topicId: true },
    });
    try {
      await adminAgent
        .patch(`/api/admin/vocabulary/topics/${sampleWord.topicId}`)
        .send({ isActive: false })
        .expect(200);
      await learnerAgent
        .get(`/api/vocabulary/words/${sampleWord.id}`)
        .expect(404);
    } finally {
      await prisma.vocabularyTopic.update({
        where: { id: sampleWord.topicId },
        data: { isActive: true },
      });
    }

    // TC-GRAM-04: Hide GrammarGroup -> its lesson returns 404 to learner
    const sampleLesson = await prisma.grammarLesson.findFirstOrThrow({
      where: { isActive: true, group: { isActive: true } },
      select: { id: true, groupId: true },
    });
    try {
      await prisma.grammarGroup.update({
        where: { id: sampleLesson.groupId },
        data: { isActive: false },
      });
      await learnerAgent
        .get(`/api/grammar/lessons/${sampleLesson.id}`)
        .expect(404);
    } finally {
      await prisma.grammarGroup.update({
        where: { id: sampleLesson.groupId },
        data: { isActive: true },
      });
    }

    // TC-GRAM-03: Submit wrong exerciseId -> 400
    await learnerAgent
      .post(`/api/grammar/lessons/${sampleLesson.id}/submit`)
      .send({
        answers: [{ exerciseId: 'wrong-exercise-id', userAnswer: 'test' }],
      })
      .expect(400);

    // TC-ADM-04: Admin updating word with non-existent topicId -> 400 (not 500)
    await adminAgent
      .patch(`/api/admin/vocabulary/words/${sampleWord.id}`)
      .send({ topicId: 'fake-topic-id-999' })
      .expect(400);
  });

  it('TC-CONV-05, TC-CONV-08, TC-AI-02, TC-SYS-03: Conversation ended/assistant guards, concurrent endSession & AI Tutor validation', async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.post('/api/auth/login').send({ email: emailB, password }).expect(200);
    const userB = await prisma.user.findUniqueOrThrow({
      where: { email: emailB },
    });

    // TC-AI-02: Empty & >1500 char question rejected with 400
    await agent.post('/api/ai-tutor/ask').send({ question: '' }).expect(400);
    await agent
      .post('/api/ai-tutor/ask')
      .send({ question: 'a'.repeat(1501) })
      .expect(400);

    // Seed an active conversation with 1 assistant + 1 user message directly
    const session = await prisma.voiceConversationSession.create({
      data: {
        userId: userB.id,
        topic: 'DAILY_LIFE',
        scenarioCode: 'SCEN-DAILY-COFFEE',
        scenarioTitleVi: 'Gọi đồ tại quán cà phê',
        aiRoleVi: 'Nhân viên pha chế',
        level: 'BEGINNER',
        status: ConversationSessionStatus.ACTIVE,
        turnCount: 1,
        totalDurationSeconds: 4.5,
      },
    });
    const aiMsg = await prisma.voiceConversationMessage.create({
      data: {
        sessionId: session.id,
        role: MessageRole.ASSISTANT,
        transcript: 'Hi! What can I get you?',
      },
    });
    await prisma.voiceConversationMessage.create({
      data: {
        sessionId: session.id,
        role: MessageRole.USER,
        transcript: 'I want iced latte.',
        durationSeconds: 2.0,
      },
    });

    // TC-CONV-05: Suggesting on ASSISTANT message -> 400
    await agent
      .post(`/api/voice-conversation/sessions/${session.id}/suggest`)
      .send({ messageId: aiMsg.id })
      .expect(400);

    // TC-CONV-08: 2 concurrent endSession calls create EXACTLY 1 LearningActivity
    await Promise.all([
      agent.post(`/api/voice-conversation/sessions/${session.id}/end`).expect(200),
      agent.post(`/api/voice-conversation/sessions/${session.id}/end`).expect(200),
    ]);
    const activities = await prisma.learningActivity.findMany({
      where: {
        userId: userB.id,
        moduleType: LearningModuleType.VOICE_CONVERSATION,
        referenceId: session.id,
      },
    });
    expect(activities.length).toBe(1);

    // TC-CONV-05: Sending audio to ENDED session -> 400
    await agent
      .post(`/api/voice-conversation/sessions/${session.id}/voice-turn`)
      .attach('audio', Buffer.from('RIFF1234WAVE'), 'test.wav')
      .expect(400);

    // TC-SYS-03: Temp audio directory has no leftover job subdirectories
    const tmpAudioDir = path.join(os.tmpdir(), 'linguamate-private-audio');
    if (fs.existsSync(tmpAudioDir)) {
      const leftover = fs.readdirSync(tmpAudioDir);
      expect(leftover.length).toBe(0);
    }
  });
});

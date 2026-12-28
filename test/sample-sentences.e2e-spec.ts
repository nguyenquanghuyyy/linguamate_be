import * as fs from 'fs';
import * as path from 'path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('SampleSentences Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const learnerEmail = `e2e-pron2-${Date.now()}@example.com`;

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
    await prisma.user.deleteMany({ where: { email: learnerEmail } });
    await app.close();
  });

  it('blocks unauthenticated access to /api/sample-sentences (401)', async () => {
    await request(app.getHttpServer()).get('/api/sample-sentences').expect(401);
  });

  it('PRON-01 & PRON-02: verifies >= 50 seeded sentences, topic/level/search filtering, detail lookup, 404 handling, and valid audio files', async () => {
    const agent = request.agent(app.getHttpServer());

    await agent
      .post('/api/auth/register')
      .send({
        fullName: 'Pronunciation Tester',
        email: learnerEmail,
        password: 'Password123',
      })
      .expect(201);

    // 1. Summary check: >= 50 active sentences
    const summaryRes = await agent
      .get('/api/sample-sentences/summary')
      .expect(200);
    expect(summaryRes.body.totalActive).toBeGreaterThanOrEqual(50);
    expect(summaryRes.body.byLevel.BEGINNER).toBeGreaterThan(0);
    expect(summaryRes.body.byTopic.DAILY_LIFE).toBeGreaterThan(0);

    // 2. Full list pagination check
    const listRes = await agent
      .get('/api/sample-sentences?page=1&limit=100')
      .expect(200);
    expect(listRes.body.meta.total).toBeGreaterThanOrEqual(50);
    expect(listRes.body.items.length).toBeGreaterThanOrEqual(50);

    // Verify every seeded sentence has real content, IPA, meaning, tip and existing WAV file
    const webPublicDir = path.resolve(__dirname, '../../web/public');
    for (const item of listRes.body.items) {
      expect(item.content.length).toBeGreaterThan(10);
      expect(item.phoneticIpa.startsWith('/')).toBe(true);
      expect(item.vietnameseMeaning.length).toBeGreaterThan(5);
      expect(item.audioUrl).toMatch(/^\/audio\/sentences\/SENT-\d{3}\.wav$/);

      const audioDiskPath = path.join(webPublicDir, item.audioUrl);
      expect(fs.existsSync(audioDiskPath)).toBe(true);
      const stat = fs.statSync(audioDiskPath);
      // Must be real PCM audio (> 10 KB), not an empty 44-byte header
      expect(stat.size).toBeGreaterThan(10000);
    }

    // 3. Topic + Level filtering check
    const filteredRes = await agent
      .get('/api/sample-sentences?topic=WORK_OFFICE&level=INTERMEDIATE')
      .expect(200);
    expect(filteredRes.body.items.length).toBeGreaterThan(0);
    for (const s of filteredRes.body.items) {
      expect(s.topic).toBe('WORK_OFFICE');
      expect(s.level).toBe('INTERMEDIATE');
    }

    // 4. Keyword search check
    const searchRes = await agent
      .get('/api/sample-sentences?search=airport')
      .expect(200);
    expect(searchRes.body.items.length).toBeGreaterThan(0);

    // 5. Invalid enum validation check (SYS-02)
    await agent
      .get('/api/sample-sentences?level=INVALID_LEVEL')
      .expect(400);

    // 6. Select single sentence by ID & verify 404 on unknown ID
    const firstId = listRes.body.items[0].id as string;
    const detailRes = await agent
      .get(`/api/sample-sentences/${firstId}`)
      .expect(200);
    expect(detailRes.body.sentence.id).toBe(firstId);

    await agent
      .get('/api/sample-sentences/non-existent-sentence-id')
      .expect(404);
  });
});

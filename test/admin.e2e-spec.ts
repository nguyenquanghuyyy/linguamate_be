import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole } from '@prisma/client';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Admin Content Management & RBAC Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const learnerEmail = `e2e-learner-${Date.now()}@example.com`;
  const adminEmail = `e2e-admin-${Date.now()}@example.com`;
  const testCodeSuffix = `${Date.now()}`.slice(-5);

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
    await prisma.sampleSentence.deleteMany({
      where: { code: `SENT-T${testCodeSuffix}` },
    });
    await prisma.vocabularyWord.deleteMany({
      where: { code: `WORD-T${testCodeSuffix}` },
    });
    await prisma.grammarExercise.deleteMany({
      where: { code: `GEX-T${testCodeSuffix}` },
    });
    await prisma.user.deleteMany({
      where: { email: { in: [learnerEmail, adminEmail] } },
    });
    await app.close();
  });

  it('SYS-01: blocks unauthenticated (401) and LEARNER (403), allows ADMIN full CRUD & hide/show across all content types', async () => {
    // 1. Unauthenticated -> 401
    await request(app.getHttpServer()).get('/api/admin/overview').expect(401);

    const learnerAgent = request.agent(app.getHttpServer());
    const adminAgent = request.agent(app.getHttpServer());

    await learnerAgent
      .post('/api/auth/register')
      .send({
        fullName: 'Regular Learner',
        email: learnerEmail,
        password: 'Password123',
      })
      .expect(201);

    const regAdmin = await adminAgent
      .post('/api/auth/register')
      .send({
        fullName: 'Content Admin',
        email: adminEmail,
        password: 'Password123',
      })
      .expect(201);

    // 2. LEARNER trying to access admin endpoints -> 403 Forbidden
    await learnerAgent.get('/api/admin/overview').expect(403);
    await learnerAgent.get('/api/admin/sentences').expect(403);
    await learnerAgent
      .post('/api/admin/sentences')
      .send({ code: 'HACK-01' })
      .expect(403);

    // Promote admin user in DB and re-login so JWT gets ADMIN role
    await prisma.user.update({
      where: { id: regAdmin.body.user.id },
      data: { role: UserRole.ADMIN },
    });
    await adminAgent
      .post('/api/auth/login')
      .send({ email: adminEmail, password: 'Password123' })
      .expect(200);

    // 3. ADMIN can view overview
    const ov = await adminAgent.get('/api/admin/overview').expect(200);
    expect(ov.body.sentences.active).toBeGreaterThanOrEqual(60);
    expect(ov.body.vocabulary.wordsActive).toBeGreaterThanOrEqual(64);
    expect(ov.body.grammar.lessonsActive).toBeGreaterThanOrEqual(12);

    // 4. ADMIN CRUD on SampleSentence: create -> visible to learner -> hide -> invisible to learner -> delete
    const createdSent = await adminAgent
      .post('/api/admin/sentences')
      .send({
        code: `SENT-T${testCodeSuffix}`,
        content: 'Admin test sentence for verification.',
        phoneticIpa: '/ˈædmɪn test ˈsentəns/',
        vietnameseMeaning: 'Câu kiểm thử của quản trị viên.',
        pronunciationTip: 'Đọc rõ phụ âm cuối.',
        focusSounds: '/t/, /s/',
        topic: 'DAILY_LIFE',
        level: 'BEGINNER',
      })
      .expect(201);
    const sentId = createdSent.body.sentence.id as string;

    await learnerAgent.get(`/api/sample-sentences/${sentId}`).expect(200);

    await adminAgent
      .patch(`/api/admin/sentences/${sentId}`)
      .send({ isActive: false })
      .expect(200);

    await learnerAgent.get(`/api/sample-sentences/${sentId}`).expect(404);

    const delSent = await adminAgent
      .delete(`/api/admin/sentences/${sentId}`)
      .expect(200);
    expect(delSent.body.action).toBe('deleted');

    // 5. ADMIN CRUD on Vocabulary Word & Grammar Exercise
    const vocCat = await adminAgent
      .get('/api/admin/vocabulary/catalog')
      .expect(200);
    const firstTopicId = vocCat.body.topics[0].id as string;

    const createdWord = await adminAgent
      .post('/api/admin/vocabulary/words')
      .send({
        topicId: firstTopicId,
        code: `WORD-T${testCodeSuffix}`,
        word: 'resilient',
        phoneticIpa: '/rɪˈzɪliənt/',
        partOfSpeech: 'adjective',
        meaningVi: 'kiên cường, bền bỉ',
        explanationVi: 'Khả năng phục hồi nhanh sau khó khăn.',
        exampleEn: 'She is very resilient under pressure.',
        exampleVi: 'Cô ấy rất kiên cường dưới áp lực.',
      })
      .expect(201);
    await adminAgent
      .patch(`/api/admin/vocabulary/words/${createdWord.body.word.id}`)
      .send({ meaningVi: 'kiên cường, dẻo dai' })
      .expect(200);
    await adminAgent
      .delete(`/api/admin/vocabulary/words/${createdWord.body.word.id}`)
      .expect(200);

    const gramCat = await adminAgent
      .get('/api/admin/grammar/catalog')
      .expect(200);
    const firstLessonId = gramCat.body.lessons[0].id as string;

    const createdEx = await adminAgent
      .post('/api/admin/grammar/exercises')
      .send({
        lessonId: firstLessonId,
        code: `GEX-T${testCodeSuffix}`,
        questionType: 'FILL_BLANK',
        promptVi: 'Điền động từ đúng:',
        sentenceEn: 'He ______ (study) English daily.',
        correctAnswer: 'studies',
        explanationVi: 'Ngôi thứ 3 số ít đổi y -> ies.',
        relatedRuleVi: 'He/She/It + V-s/es.',
        extraExampleEn: 'She tries hard.',
        extraExampleVi: 'Cô ấy cố gắng chăm chỉ.',
      })
      .expect(201);
    await adminAgent
      .patch(`/api/admin/grammar/exercises/${createdEx.body.exercise.id}`)
      .send({ promptVi: 'Điền dạng đúng của động từ:' })
      .expect(200);
    await adminAgent
      .delete(`/api/admin/grammar/exercises/${createdEx.body.exercise.id}`)
      .expect(200);
  });
});

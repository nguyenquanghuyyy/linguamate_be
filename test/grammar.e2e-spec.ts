import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Grammar Learning Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const emailA = `e2e-gram-a-${Date.now()}@example.com`;
  const emailB = `e2e-gram-b-${Date.now()}@example.com`;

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

  it('ERR-01: blocks unauthenticated access to /api/grammar/groups', async () => {
    await request(app.getHttpServer()).get('/api/grammar/groups').expect(401);
  });

  it('GRAM-01..05, PROG-01 & DASH-01: verifies hierarchical groups, lesson detail, hidden answers before submit, grading & explanations, mastery update, dashboard sync, and user isolation', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'Grammar Learner A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);

    await agentB
      .post('/api/auth/register')
      .send({
        fullName: 'Grammar Learner B',
        email: emailB,
        password: 'Password123',
      })
      .expect(201);

    // 1. GRAM-01: Groups -> Lessons hierarchy
    const groupsRes = await agentA.get('/api/grammar/groups').expect(200);
    expect(groupsRes.body.groups.length).toBeGreaterThanOrEqual(4);
    expect(groupsRes.body.summary.totalLessons).toBeGreaterThanOrEqual(12);
    const firstLesson = groupsRes.body.groups[0].lessons[0] as {
      id: string;
      code: string;
      exerciseCount: number;
    };
    expect(firstLesson.exerciseCount).toBe(4);

    // 2. GRAM-02: Lesson detail with Vietnamese theory, formulas, usages, mistakes
    const detailRes = await agentA
      .get(`/api/grammar/lessons/${firstLesson.id}`)
      .expect(200);
    expect(detailRes.body.lesson.formulas.length).toBeGreaterThanOrEqual(1);
    expect(detailRes.body.lesson.usages.length).toBeGreaterThanOrEqual(1);
    expect(detailRes.body.lesson.commonMistakes.length).toBeGreaterThanOrEqual(
      1,
    );

    // 3. GRAM-03: Fetch exercises (MUST NOT leak correctAnswer or acceptedAnswers)
    const exRes = await agentA
      .get(`/api/grammar/lessons/${firstLesson.id}/exercises`)
      .expect(200);
    expect(exRes.body.exercises).toHaveLength(4);
    expect(exRes.body.exercises[0].correctAnswer).toBeUndefined();
    expect(exRes.body.exercises[0].acceptedAnswers).toBeUndefined();

    // Fetch true answers from DB directly for deterministic grading test
    const dbExercises = await prisma.grammarExercise.findMany({
      where: { lessonId: firstLesson.id, isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    // Submit 1/4 right (25%) -> NEEDS_REVIEW
    const failSubmit = await agentA
      .post(`/api/grammar/lessons/${firstLesson.id}/submit`)
      .send({
        answers: [
          {
            exerciseId: dbExercises[0].id,
            userAnswer: dbExercises[0].correctAnswer,
          },
          { exerciseId: dbExercises[1].id, userAnswer: 'wrong' },
          { exerciseId: dbExercises[2].id, userAnswer: 'wrong' },
          { exerciseId: dbExercises[3].id, userAnswer: 'wrong' },
        ],
      })
      .expect(200);

    expect(failSubmit.body.scorePercent).toBe(25);
    expect(failSubmit.body.progress.masteryStatus).toBe('NEEDS_REVIEW');
    expect(failSubmit.body.results[1].explanationVi.length).toBeGreaterThan(10);
    expect(failSubmit.body.results[1].relatedRuleVi.length).toBeGreaterThan(5);

    // Submit 4/4 right (100%) -> MASTERED
    const passSubmit = await agentA
      .post(`/api/grammar/lessons/${firstLesson.id}/submit`)
      .send({
        answers: dbExercises.map((ex) => ({
          exerciseId: ex.id,
          userAnswer: ex.correctAnswer,
        })),
      })
      .expect(200);

    expect(passSubmit.body.scorePercent).toBe(100);
    expect(passSubmit.body.progress.masteryStatus).toBe('MASTERED');
    expect(passSubmit.body.progress.attemptsCount).toBe(2);

    // 4. Verify Dashboard reflects Grammar progress for User A and isolates User B
    const dashA = await agentA.get('/api/dashboard/overview').expect(200);
    expect(dashA.body.grammar.totalLessons).toBeGreaterThanOrEqual(12);
    expect(dashA.body.grammar.masteredLessons).toBe(1);
    expect(dashA.body.grammar.attemptCount).toBe(2);
    expect(dashA.body.grammar.avgScorePercent).toBe(62.5);

    const dashB = await agentB.get('/api/dashboard/overview').expect(200);
    expect(dashB.body.grammar.masteredLessons).toBe(0);
    expect(dashB.body.grammar.attemptCount).toBe(0);
  });
});

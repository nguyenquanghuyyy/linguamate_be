import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Auth & Users Integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const emailA = `e2e-a-${Date.now()}@example.com`;
  const emailB = `e2e-b-${Date.now()}@example.com`;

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

  it('GET /api/health returns 200 with database up', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('up');
  });

  it('ERR-01: blocks unauthenticated access to /api/users/me', async () => {
    await request(app.getHttpServer()).get('/api/users/me').expect(401);
  });

  it('full lifecycle: register -> profile -> ownership check (ERR-02) -> change password -> logout', async () => {
    const agentA = request.agent(app.getHttpServer());
    const agentB = request.agent(app.getHttpServer());

    // 1. Register User A (AUTH-01)
    const regA = await agentA
      .post('/api/auth/register')
      .send({
        fullName: 'Hoc Vien A',
        email: emailA,
        password: 'Password123',
      })
      .expect(201);

    const userAId = regA.body.user.id as string;
    expect(regA.body.user.email).toBe(emailA);
    expect(regA.body.user.passwordHash).toBeUndefined();

    // 2. Duplicate register blocked with 409
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: emailA, password: 'Password123' })
      .expect(409);

    // 3. Register User B
    const regB = await agentB
      .post('/api/auth/register')
      .send({
        fullName: 'Hoc Vien B',
        email: emailB,
        password: 'Password123',
      })
      .expect(201);
    const userBId = regB.body.user.id as string;

    // 4. Read & update own profile (AUTH-04)
    const updated = await agentA
      .patch('/api/users/me')
      .send({
        fullName: 'Hoc Vien A Updated',
        englishLevel: 'INTERMEDIATE',
        learningGoal: 'Phát âm chuẩn Mỹ',
      })
      .expect(200);

    expect(updated.body.user.fullName).toBe('Hoc Vien A Updated');
    expect(updated.body.user.englishLevel).toBe('INTERMEDIATE');

    // 5. Reject unauthorized field tampering (SYS-02)
    await agentA
      .patch('/api/users/me')
      .send({ role: 'ADMIN' })
      .expect(400);

    // 6. ERR-02: User A cannot read User B's profile
    await agentA.get(`/api/users/${userBId}`).expect(403);
    // User A can read own profile by ID
    await agentA.get(`/api/users/${userAId}`).expect(200);

    // 7. Change password (AUTH-05) revokes old sessions
    await agentA
      .post('/api/auth/change-password')
      .send({
        currentPassword: 'Password123',
        newPassword: 'NewPassword456',
      })
      .expect(200);

    // Old credentials rejected
    await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: emailA, password: 'Password123' })
      .expect(401);

    // New credentials accepted (AUTH-02)
    await agentA
      .post('/api/auth/login')
      .send({ email: emailA, password: 'NewPassword456' })
      .expect(200);

    // 8. Refresh works while logged in, then Logout (AUTH-03) revokes session AND invalidates copied access_token immediately
    const refreshRes = await agentA.post('/api/auth/refresh').expect(200);
    const setCookieHeader = refreshRes.get('Set-Cookie');
    const accessCookiePair = setCookieHeader
      ?.find((c) => c.startsWith('access_token='))
      ?.split(';')[0];
    const copiedAccessToken = accessCookiePair?.replace('access_token=', '');
    expect(copiedAccessToken).toBeTruthy();

    await agentA.post('/api/auth/logout').expect(200);
    await agentA.get('/api/users/me').expect(401);

    // Even if an attacker copied the still-unexpired access_token as a Bearer header, sid check rejects it immediately (0s window)
    await request(app.getHttpServer())
      .get('/api/users/me')
      .set('Authorization', `Bearer ${copiedAccessToken}`)
      .expect(401);
  });
});

import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { createOriginCsrfGuardMiddleware } from './common/utils/security.util';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 4000);
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const corsOrigin = configService.get<string>(
    'CORS_ORIGIN',
    'http://localhost:3000',
  );

  // Tin cậy reverse proxy (Render/Nginx) ở production để rate limit tính đúng IP người dùng thật
  if (nodeEnv === 'production') {
    app.set('trust proxy', 1);
  }

  // Bảo mật HTTP headers
  app.use(helmet());
  app.use(cookieParser());

  // Cấu hình CORS theo biến môi trường (hỗ trợ nhiều origin ngăn cách bởi dấu phẩy)
  const allowedOrigins = corsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  // Chống CSRF cho các request thay đổi trạng thái (POST/PUT/PATCH/DELETE) xác thực qua Cookie
  app.use(createOriginCsrfGuardMiddleware(allowedOrigins));

  // Prefix thống nhất cho toàn bộ REST API
  app.setGlobalPrefix('api');

  // Validate chặt chẽ mọi dữ liệu đầu vào (SYS-02)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.enableShutdownHooks();

  await app.listen(port);
  logger.log(`LinguaMate API is running on port ${port}`);
}

void bootstrap();

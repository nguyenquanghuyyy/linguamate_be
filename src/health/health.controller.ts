import { Controller, Get, HttpStatus, Logger, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check(@Res() res: Response): Promise<void> {
    const timestamp = new Date().toISOString();
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      res.status(HttpStatus.OK).json({
        status: 'ok',
        service: 'linguamate-api',
        database: 'up',
        timestamp,
      });
    } catch (error) {
      this.logger.error(
        `Health check failed: ${error instanceof Error ? error.message : 'DB unreachable'}`,
      );
      res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        status: 'error',
        service: 'linguamate-api',
        database: 'down',
        timestamp,
      });
    }
  }
}

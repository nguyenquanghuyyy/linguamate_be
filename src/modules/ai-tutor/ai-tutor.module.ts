import { Module } from '@nestjs/common';
import { DailyQuotaService } from '../pronunciation/daily-quota.service';
import { AiTutorController } from './ai-tutor.controller';
import { AiTutorService } from './ai-tutor.service';
import {
  GEMINI_PROVIDER,
  GeminiRestProvider,
} from './providers/gemini.provider';

@Module({
  controllers: [AiTutorController],
  providers: [
    DailyQuotaService,
    AiTutorService,
    {
      provide: GEMINI_PROVIDER,
      useClass: GeminiRestProvider,
    },
  ],
  exports: [AiTutorService, GEMINI_PROVIDER, DailyQuotaService],
})
export class AiTutorModule {}

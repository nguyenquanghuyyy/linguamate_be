import { Module } from '@nestjs/common';
import { AiTutorService } from './ai-tutor.service';
import {
  GEMINI_PROVIDER,
  GeminiRestProvider,
} from './providers/gemini.provider';

@Module({
  providers: [
    AiTutorService,
    {
      provide: GEMINI_PROVIDER,
      useClass: GeminiRestProvider,
    },
  ],
  exports: [AiTutorService, GEMINI_PROVIDER],
})
export class AiTutorModule {}

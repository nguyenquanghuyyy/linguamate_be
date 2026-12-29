import { Module } from '@nestjs/common';
import { AiTutorModule } from '../ai-tutor/ai-tutor.module';
import { PronunciationModule } from '../pronunciation/pronunciation.module';
import {
  GEMINI_LIVE_PROVIDER,
  GeminiLiveWsProvider,
} from './providers/gemini-live.provider';
import { VoiceConversationController } from './voice-conversation.controller';
import { VoiceConversationService } from './voice-conversation.service';

@Module({
  imports: [PronunciationModule, AiTutorModule],
  controllers: [VoiceConversationController],
  providers: [
    VoiceConversationService,
    {
      provide: GEMINI_LIVE_PROVIDER,
      useClass: GeminiLiveWsProvider,
    },
  ],
  exports: [VoiceConversationService, GEMINI_LIVE_PROVIDER],
})
export class VoiceConversationModule {}

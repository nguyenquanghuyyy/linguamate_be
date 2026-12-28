import { Module } from '@nestjs/common';
import { SampleSentencesModule } from '../sample-sentences/sample-sentences.module';
import { AudioNormalizerService } from './audio-normalizer.service';
import { DailyQuotaService } from './daily-quota.service';
import { PronunciationController } from './pronunciation.controller';
import { PronunciationService } from './pronunciation.service';
import {
  AZURE_SPEECH_PROVIDER,
  AzureSpeechRestProvider,
} from './providers/azure-speech.provider';

@Module({
  imports: [SampleSentencesModule],
  controllers: [PronunciationController],
  providers: [
    AudioNormalizerService,
    DailyQuotaService,
    PronunciationService,
    {
      provide: AZURE_SPEECH_PROVIDER,
      useClass: AzureSpeechRestProvider,
    },
  ],
  exports: [PronunciationService, DailyQuotaService],
})
export class PronunciationModule {}

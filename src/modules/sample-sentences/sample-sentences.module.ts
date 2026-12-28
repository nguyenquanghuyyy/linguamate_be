import { Module } from '@nestjs/common';
import { SampleSentencesController } from './sample-sentences.controller';
import { SampleSentencesService } from './sample-sentences.service';

@Module({
  controllers: [SampleSentencesController],
  providers: [SampleSentencesService],
  exports: [SampleSentencesService],
})
export class SampleSentencesModule {}

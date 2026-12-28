import { Controller, Get, Param, Query } from '@nestjs/common';
import { QuerySampleSentencesDto } from './dto/query-sample-sentences.dto';
import { SampleSentencesService } from './sample-sentences.service';

@Controller('sample-sentences')
export class SampleSentencesController {
  constructor(
    private readonly sampleSentencesService: SampleSentencesService,
  ) {}

  @Get()
  async findAll(@Query() query: QuerySampleSentencesDto) {
    return this.sampleSentencesService.findAll(query);
  }

  @Get('summary')
  async getSummary() {
    return this.sampleSentencesService.getSummary();
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    const sentence = await this.sampleSentencesService.findOneById(id);
    return { sentence };
  }
}

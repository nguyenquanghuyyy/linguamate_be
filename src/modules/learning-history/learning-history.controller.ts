import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { QueryHistoryDto } from './dto/query-history.dto';
import { LearningHistoryService } from './learning-history.service';

@Controller('learning-history')
export class LearningHistoryController {
  constructor(
    private readonly learningHistoryService: LearningHistoryService,
  ) {}

  @Get('pronunciation')
  async listPronunciation(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryHistoryDto,
  ) {
    return this.learningHistoryService.listPronunciationHistory(
      user.userId,
      query,
    );
  }

  @Get('pronunciation/:id')
  async getPronunciationDetail(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.learningHistoryService.getPronunciationHistoryDetail(
      id,
      user.userId,
    );
  }
}

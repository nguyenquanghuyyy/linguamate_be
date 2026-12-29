import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { SubmitGrammarLessonDto } from './dto/grammar.dto';
import { GrammarService } from './grammar.service';

@Controller('grammar')
export class GrammarController {
  constructor(private readonly grammarService: GrammarService) {}

  @Get('groups')
  async getGroups(@CurrentUser() user: AuthenticatedUser) {
    return this.grammarService.getGroupsAndOverview(user.userId);
  }

  @Get('lessons/:id')
  async getLessonDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const lesson = await this.grammarService.getLessonDetail(user.userId, id);
    return { lesson };
  }

  @Get('lessons/:id/exercises')
  async getLessonExercises(@Param('id') id: string) {
    return this.grammarService.getLessonExercises(id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('lessons/:id/submit')
  async submitLesson(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SubmitGrammarLessonDto,
  ) {
    return this.grammarService.submitLessonExercises(user.userId, id, dto);
  }
}

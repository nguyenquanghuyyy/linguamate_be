import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import {
  FlashcardReviewDto,
  GenerateQuizDto,
  QuerySrsSessionDto,
  QueryVocabularyWordsDto,
  SubmitQuizDto,
  ToggleFavoriteDto,
} from './dto/vocabulary.dto';
import { VocabularyService } from './vocabulary.service';

@Controller('vocabulary')
export class VocabularyController {
  constructor(private readonly vocabularyService: VocabularyService) {}

  @Get('srs/summary')
  async getSrsSummary(@CurrentUser() user: AuthenticatedUser) {
    return this.vocabularyService.getSrsSummary(user.userId);
  }

  @Get('srs/session')
  async getSrsSession(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QuerySrsSessionDto,
  ) {
    return this.vocabularyService.getSrsSession(user.userId, query);
  }

  @Get('categories')
  async getCategories(@CurrentUser() user: AuthenticatedUser) {
    return this.vocabularyService.getCategoriesAndOverview(user.userId);
  }

  @Get('words')
  async listWords(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: QueryVocabularyWordsDto,
  ) {
    return this.vocabularyService.listWords(user.userId, query);
  }

  @Get('words/:id')
  async getWordDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const word = await this.vocabularyService.getWordDetail(user.userId, id);
    return { word };
  }

  @HttpCode(HttpStatus.OK)
  @Post('words/:id/favorite')
  async toggleFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: ToggleFavoriteDto,
  ) {
    return this.vocabularyService.toggleFavorite(user.userId, id, dto);
  }

  @HttpCode(HttpStatus.OK)
  @Post('words/:id/flashcard')
  async recordFlashcard(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: FlashcardReviewDto,
  ) {
    return this.vocabularyService.recordFlashcardReview(user.userId, id, dto);
  }

  @Get('quiz')
  async generateQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: GenerateQuizDto,
  ) {
    return this.vocabularyService.generateQuiz(user.userId, query);
  }

  @HttpCode(HttpStatus.OK)
  @Post('quiz/submit')
  async submitQuiz(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitQuizDto,
  ) {
    return this.vocabularyService.submitQuiz(user.userId, dto);
  }
}

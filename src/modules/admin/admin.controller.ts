import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../../common/decorators/roles.decorator';
import { AdminService } from './admin.service';
import {
  CreateGrammarExerciseDto,
  CreateGrammarLessonDto,
  CreateSampleSentenceDto,
  CreateVocabularyTopicDto,
  CreateVocabularyWordDto,
  UpdateGrammarExerciseDto,
  UpdateGrammarLessonDto,
  UpdateSampleSentenceDto,
  UpdateVocabularyTopicDto,
  UpdateVocabularyWordDto,
} from './dto/admin.dto';

@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  // ---- Sample Sentences ----
  @Get('sentences')
  listAllSentences() {
    return this.adminService.listAllSentences();
  }

  @Post('sentences')
  createSentence(@Body() dto: CreateSampleSentenceDto) {
    return this.adminService.createSentence(dto);
  }

  @Patch('sentences/:id')
  updateSentence(
    @Param('id') id: string,
    @Body() dto: UpdateSampleSentenceDto,
  ) {
    return this.adminService.updateSentence(id, dto);
  }

  @Delete('sentences/:id')
  deleteSentence(@Param('id') id: string) {
    return this.adminService.deleteSentence(id);
  }

  // ---- Vocabulary ----
  @Get('vocabulary/catalog')
  getVocabularyCatalog() {
    return this.adminService.getVocabularyCatalog();
  }

  @Post('vocabulary/topics')
  createVocabularyTopic(@Body() dto: CreateVocabularyTopicDto) {
    return this.adminService.createVocabularyTopic(dto);
  }

  @Patch('vocabulary/topics/:id')
  updateVocabularyTopic(
    @Param('id') id: string,
    @Body() dto: UpdateVocabularyTopicDto,
  ) {
    return this.adminService.updateVocabularyTopic(id, dto);
  }

  @Delete('vocabulary/topics/:id')
  deleteVocabularyTopic(@Param('id') id: string) {
    return this.adminService.deleteVocabularyTopic(id);
  }

  @Post('vocabulary/words')
  createVocabularyWord(@Body() dto: CreateVocabularyWordDto) {
    return this.adminService.createVocabularyWord(dto);
  }

  @Patch('vocabulary/words/:id')
  updateVocabularyWord(
    @Param('id') id: string,
    @Body() dto: UpdateVocabularyWordDto,
  ) {
    return this.adminService.updateVocabularyWord(id, dto);
  }

  @Delete('vocabulary/words/:id')
  deleteVocabularyWord(@Param('id') id: string) {
    return this.adminService.deleteVocabularyWord(id);
  }

  // ---- Grammar ----
  @Get('grammar/catalog')
  getGrammarCatalog() {
    return this.adminService.getGrammarCatalog();
  }

  @Post('grammar/lessons')
  createGrammarLesson(@Body() dto: CreateGrammarLessonDto) {
    return this.adminService.createGrammarLesson(dto);
  }

  @Patch('grammar/lessons/:id')
  updateGrammarLesson(
    @Param('id') id: string,
    @Body() dto: UpdateGrammarLessonDto,
  ) {
    return this.adminService.updateGrammarLesson(id, dto);
  }

  @Delete('grammar/lessons/:id')
  deleteGrammarLesson(@Param('id') id: string) {
    return this.adminService.deleteGrammarLesson(id);
  }

  @Post('grammar/exercises')
  createGrammarExercise(@Body() dto: CreateGrammarExerciseDto) {
    return this.adminService.createGrammarExercise(dto);
  }

  @Patch('grammar/exercises/:id')
  updateGrammarExercise(
    @Param('id') id: string,
    @Body() dto: UpdateGrammarExerciseDto,
  ) {
    return this.adminService.updateGrammarExercise(id, dto);
  }

  @Delete('grammar/exercises/:id')
  deleteGrammarExercise(@Param('id') id: string) {
    return this.adminService.deleteGrammarExercise(id);
  }
}

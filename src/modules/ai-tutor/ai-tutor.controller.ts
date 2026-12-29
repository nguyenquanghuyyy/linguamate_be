import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { AiTutorService } from './ai-tutor.service';
import { AskAiTutorDto } from './dto/ai-tutor.dto';

@Controller('ai-tutor')
export class AiTutorController {
  constructor(private readonly aiTutorService: AiTutorService) {}

  @Get('threads')
  listThreads(@CurrentUser() user: AuthenticatedUser) {
    return this.aiTutorService.listThreads(user.userId);
  }

  @Get('threads/:id')
  getThreadDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.aiTutorService.getThreadDetail(user.userId, id);
  }

  @Delete('threads/:id')
  deleteThread(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.aiTutorService.deleteThread(user.userId, id);
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('ask')
  askQuestion(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AskAiTutorDto,
  ) {
    return this.aiTutorService.askQuestion(user.userId, dto);
  }
}

import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import {
  StartConversationSessionDto,
  SuggestExpressionDto,
} from './dto/voice-conversation.dto';
import { VoiceConversationService } from './voice-conversation.service';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

@Controller('voice-conversation')
export class VoiceConversationController {
  constructor(
    private readonly voiceConversationService: VoiceConversationService,
  ) {}

  @Get('scenarios')
  getScenarios() {
    return this.voiceConversationService.getScenarios();
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.voiceConversationService.listSessions(user.userId);
  }

  @Get('sessions/:id')
  getSessionDetail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.voiceConversationService.getSessionDetail(user.userId, id);
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('sessions')
  startSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartConversationSessionDto,
  ) {
    return this.voiceConversationService.startSession(user.userId, dto);
  }

  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('sessions/:id/voice-turn')
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  processVoiceTurn(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException(
        'Vui lòng gửi kèm tệp ghi âm giọng nói hợp lệ (trường "audio").',
      );
    }

    return this.voiceConversationService.processVoiceTurn({
      userId: user.userId,
      sessionId: id,
      audioBuffer: file.buffer,
    });
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('sessions/:id/suggest')
  suggestExpression(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: SuggestExpressionDto,
  ) {
    return this.voiceConversationService.suggestExpression(
      user.userId,
      id,
      dto,
    );
  }

  @HttpCode(HttpStatus.OK)
  @Post('sessions/:id/end')
  endSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.voiceConversationService.endSession(user.userId, id);
  }
}

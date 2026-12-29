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
import { AssessPronunciationDto } from './dto/assess-pronunciation.dto';
import { PronunciationService } from './pronunciation.service';

const MAX_UPLOAD_BYTES_FALLBACK = 10 * 1024 * 1024;

@Controller('pronunciation')
export class PronunciationController {
  constructor(private readonly pronunciationService: PronunciationService) {}

  @Get('quota')
  async getQuota(@CurrentUser() user: AuthenticatedUser) {
    const quota = await this.pronunciationService.getQuotaStatus(user.userId);
    return { quota };
  }

  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('assess')
  @UseInterceptors(
    FileInterceptor('audio', {
      storage: memoryStorage(),
      limits: {
        fileSize: MAX_UPLOAD_BYTES_FALLBACK,
        files: 1,
      },
    }),
  )
  async assess(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AssessPronunciationDto,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException(
        'Vui lòng đính kèm bản ghi âm giọng đọc để đánh giá.',
      );
    }

    return this.pronunciationService.assessSentenceAudio({
      userId: user.userId,
      sentenceId: dto.sentenceId,
      audioBuffer: file.buffer,
    });
  }

  @Get('attempts/:id')
  async getAttempt(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const attempt = await this.pronunciationService.getAttemptByIdForUser(
      id,
      user.userId,
    );
    return { attempt };
  }

  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('attempts/:id/explain')
  async explainAttempt(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pronunciationService.explainAttemptForUser(id, user.userId);
  }
}

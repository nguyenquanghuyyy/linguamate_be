import { EnglishLevel } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class StartConversationSessionDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng chọn tình huống hội thoại.' })
  @MaxLength(64)
  scenarioCode!: string;

  @IsOptional()
  @IsEnum(EnglishLevel, { message: 'Mức độ khó không hợp lệ.' })
  level?: EnglishLevel;
}

export class SuggestExpressionDto {
  @IsString()
  @IsNotEmpty({ message: 'Thiếu mã lượt nói cần gợi ý diễn đạt.' })
  @MaxLength(64)
  messageId!: string;
}

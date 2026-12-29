import { AiTutorCategory } from '@prisma/client';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class AskAiTutorDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập câu hỏi cho Gia sư AI.' })
  @MaxLength(1500, { message: 'Câu hỏi tối đa 1500 ký tự.' })
  question!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  threadId?: string;

  @IsOptional()
  @IsEnum(AiTutorCategory, {
    message: 'Chủ đề hỏi đáp không hợp lệ.',
  })
  category?: AiTutorCategory;
}

import { EnglishLevel, SentenceTopic } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class QuerySampleSentencesDto {
  @IsOptional()
  @IsEnum(SentenceTopic, {
    message: 'Chủ đề câu mẫu không hợp lệ.',
  })
  topic?: SentenceTopic;

  @IsOptional()
  @IsEnum(EnglishLevel, {
    message: 'Cấp độ câu mẫu không hợp lệ.',
  })
  level?: EnglishLevel;

  @IsOptional()
  @IsString({ message: 'Từ khóa tìm kiếm phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Từ khóa tìm kiếm tối đa 100 ký tự.' })
  search?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang phải là số nguyên.' })
  @Min(1, { message: 'Số trang tối thiểu là 1.' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số lượng mỗi trang phải là số nguyên.' })
  @Min(1, { message: 'Số lượng mỗi trang tối thiểu là 1.' })
  @Max(100, { message: 'Số lượng mỗi trang tối đa là 100.' })
  limit?: number = 20;
}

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

export enum HistoryPeriodFilter {
  ALL = 'ALL',
  TODAY = 'TODAY',
  SEVEN_DAYS = '7D',
  THIRTY_DAYS = '30D',
}

export class QueryHistoryDto {
  @IsOptional()
  @IsEnum(HistoryPeriodFilter, {
    message: 'Bộ lọc thời gian phải là ALL, TODAY, 7D hoặc 30D.',
  })
  period?: HistoryPeriodFilter = HistoryPeriodFilter.ALL;

  @IsOptional()
  @IsEnum(SentenceTopic, { message: 'Chủ đề không hợp lệ.' })
  topic?: SentenceTopic;

  @IsOptional()
  @IsEnum(EnglishLevel, { message: 'Cấp độ không hợp lệ.' })
  level?: EnglishLevel;

  @IsOptional()
  @IsString({ message: 'Mã câu mẫu không hợp lệ.' })
  @MaxLength(64)
  sentenceId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số trang phải là số nguyên.' })
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số bản ghi mỗi trang phải là số nguyên.' })
  @Min(1)
  @Max(50)
  limit?: number = 15;
}

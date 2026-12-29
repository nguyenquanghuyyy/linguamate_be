import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export enum VocabularyQuizSource {
  TOPIC = 'TOPIC',
  FAVORITES = 'FAVORITES',
  REVIEW = 'REVIEW',
  SRS = 'SRS',
}

export enum VocabularyQuestionType {
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  MATCH_MEANING = 'MATCH_MEANING',
  FILL_BLANK = 'FILL_BLANK',
}

export class QueryVocabularyWordsDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  topicId?: string;

  @IsOptional()
  @IsString()
  favoritesOnly?: string;

  @IsOptional()
  @IsString()
  reviewOnly?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Cấp độ SRS phải là số nguyên từ 1 đến 8.' })
  @Min(1)
  @Max(8)
  srsLevel?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class QuerySrsSessionDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Số từ ôn tập phải là số nguyên từ 0 đến 50.' })
  @Min(0, { message: 'Số từ ôn tập tối thiểu là 0.' })
  @Max(50, { message: 'Số từ ôn tập tối đa là 50 từ mỗi phiên.' })
  limit?: number = 10;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  srsLevel?: number;
}

export class ToggleFavoriteDto {
  @IsOptional()
  @IsBoolean({ message: 'Trạng thái yêu thích phải là boolean.' })
  isFavorite?: boolean;
}

export class FlashcardReviewDto {
  @IsBoolean({ message: 'Vui lòng chọn trạng thái Đã nhớ hoặc Chưa nhớ.' })
  remembered!: boolean;
}

export class GenerateQuizDto {
  @IsOptional()
  @IsEnum(VocabularyQuizSource, {
    message: 'Nguồn câu hỏi phải là TOPIC, FAVORITES, REVIEW hoặc SRS.',
  })
  source?: VocabularyQuizSource = VocabularyQuizSource.TOPIC;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  topicId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(8)
  srsLevel?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  count?: number = 8;
}

export class QuizAnswerItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  wordId!: string;

  @IsEnum(VocabularyQuestionType, {
    message: 'Loại câu hỏi không hợp lệ.',
  })
  questionType!: VocabularyQuestionType;

  @IsString()
  @MaxLength(200)
  userAnswer!: string;
}

export class SubmitQuizDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  topicId?: string;

  @IsOptional()
  @IsEnum(VocabularyQuizSource)
  source?: VocabularyQuizSource = VocabularyQuizSource.TOPIC;

  @IsArray()
  @ArrayMinSize(1, { message: 'Bài kiểm tra phải có ít nhất 1 câu trả lời.' })
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => QuizAnswerItemDto)
  answers!: QuizAnswerItemDto[];
}

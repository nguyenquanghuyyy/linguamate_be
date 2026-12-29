import { Type } from 'class-transformer';
import {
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
import {
  EnglishLevel,
  GrammarExerciseType,
  SentenceTopic,
} from '@prisma/client';

// ==========================================
// 1. SAMPLE SENTENCES (PRON-01)
// ==========================================

export class CreateSampleSentenceDto {
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã câu mẫu (ví dụ: SENT-061).' })
  @MaxLength(32)
  code!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung câu tiếng Anh.' })
  @MaxLength(500)
  content!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập phiên âm IPA.' })
  @MaxLength(500)
  phoneticIpa!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nghĩa tiếng Việt.' })
  @MaxLength(500)
  vietnameseMeaning!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mẹo luyện phát âm.' })
  @MaxLength(1000)
  pronunciationTip!: string;

  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập âm trọng tâm.' })
  @MaxLength(200)
  focusSounds!: string;

  @IsEnum(SentenceTopic, { message: 'Chủ đề câu mẫu không hợp lệ.' })
  topic!: SentenceTopic;

  @IsEnum(EnglishLevel, { message: 'Cấp độ câu mẫu không hợp lệ.' })
  level!: EnglishLevel;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  audioUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateSampleSentenceDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  content?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  phoneticIpa?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  vietnameseMeaning?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  pronunciationTip?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  focusSounds?: string;

  @IsOptional()
  @IsEnum(SentenceTopic)
  topic?: SentenceTopic;

  @IsOptional()
  @IsEnum(EnglishLevel)
  level?: EnglishLevel;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  audioUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

// ==========================================
// 2. VOCABULARY TOPICS & WORDS (VOC-01..02)
// ==========================================

export class CreateVocabularyTopicDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  categoryId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  descriptionVi!: string;

  @IsEnum(EnglishLevel)
  level!: EnglishLevel;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateVocabularyTopicDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  categoryId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameEn?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameVi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  descriptionVi?: string;

  @IsOptional()
  @IsEnum(EnglishLevel)
  level?: EnglishLevel;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateVocabularyWordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  topicId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  word!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  phoneticIpa!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  partOfSpeech!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  meaningVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  explanationVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleVi!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  audioUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateVocabularyWordDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  topicId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  word?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  phoneticIpa?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  partOfSpeech?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  meaningVi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  explanationVi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleEn?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleVi?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  audioUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(9999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

// ==========================================
// 3. GRAMMAR LESSONS & EXERCISES (GRAM-01..04)
// ==========================================

export class GrammarFormulaInputDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  structure!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleVi!: string;
}

export class GrammarUsageInputDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(600)
  detailVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleVi!: string;
}

export class GrammarMistakeInputDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  wrongEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  rightEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  noteVi!: string;
}

export class CreateGrammarLessonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  groupId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleVi!: string;

  @IsEnum(EnglishLevel)
  level!: EnglishLevel;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  summaryVi!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GrammarFormulaInputDto)
  formulas!: GrammarFormulaInputDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GrammarUsageInputDto)
  usages!: GrammarUsageInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrammarMistakeInputDto)
  commonMistakes?: GrammarMistakeInputDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateGrammarLessonDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  groupId?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleEn?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleVi?: string;

  @IsOptional()
  @IsEnum(EnglishLevel)
  level?: EnglishLevel;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  summaryVi?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrammarFormulaInputDto)
  formulas?: GrammarFormulaInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrammarUsageInputDto)
  usages?: GrammarUsageInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrammarMistakeInputDto)
  commonMistakes?: GrammarMistakeInputDto[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateGrammarExerciseDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  lessonId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsEnum(GrammarExerciseType)
  questionType!: GrammarExerciseType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  promptVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  sentenceEn!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  correctAnswer!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedAnswers?: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  explanationVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  relatedRuleVi!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  extraExampleEn!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  extraExampleVi!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateGrammarExerciseDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  lessonId?: string;

  @IsOptional()
  @IsEnum(GrammarExerciseType)
  questionType?: GrammarExerciseType;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  promptVi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  sentenceEn?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  correctAnswer?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  acceptedAnswers?: string[];

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  explanationVi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  relatedRuleVi?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  extraExampleEn?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  extraExampleVi?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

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
  Matches,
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
import { TrimString } from '../../../common/decorators/trim-string.decorator';

/**
 * Chỉ chấp nhận chuỗi rỗng (để Backend tự gán đường dẫn mặc định), đường dẫn nội bộ /audio/... không chứa '..',
 * hoặc URL https:// hợp lệ trỏ tới tệp âm thanh (.wav, .mp3, .ogg, .m4a). Chặn javascript:, data:, file:, http:// tracking.
 */
const SAFE_AUDIO_URL_REGEX =
  /^$|^(\/audio\/(?!.*\.\.)[A-Za-z0-9/_-]+(\.[A-Za-z0-9_-]+)*\.(wav|mp3|ogg|m4a)|https:\/\/[A-Za-z0-9.-]+(\/(?!.*\.\.)[A-Za-z0-9/_.-]+)*\.(wav|mp3|ogg|m4a))$/i;
const SAFE_AUDIO_URL_MSG =
  'Đường dẫn audio chỉ chấp nhận tệp nội bộ /audio/... hoặc https://... định dạng .wav, .mp3, .ogg, .m4a.';

// ==========================================
// 1. SAMPLE SENTENCES (PRON-01)
// ==========================================

export class CreateSampleSentenceDto {
  @TrimString()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mã câu mẫu (ví dụ: SENT-061).' })
  @MaxLength(32)
  code!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nội dung câu tiếng Anh.' })
  @MaxLength(500)
  content!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập phiên âm IPA.' })
  @MaxLength(500)
  phoneticIpa!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập nghĩa tiếng Việt.' })
  @MaxLength(500)
  vietnameseMeaning!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập mẹo luyện phát âm.' })
  @MaxLength(1000)
  pronunciationTip!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty({ message: 'Vui lòng nhập âm trọng tâm.' })
  @MaxLength(200)
  focusSounds!: string;

  @IsEnum(SentenceTopic, { message: 'Chủ đề câu mẫu không hợp lệ.' })
  topic!: SentenceTopic;

  @IsEnum(EnglishLevel, { message: 'Cấp độ câu mẫu không hợp lệ.' })
  level!: EnglishLevel;

  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(300)
  @Matches(SAFE_AUDIO_URL_REGEX, { message: SAFE_AUDIO_URL_MSG })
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  content?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  phoneticIpa?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  vietnameseMeaning?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  pronunciationTip?: string;

  @IsOptional()
  @TrimString()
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
  @TrimString()
  @IsString()
  @MaxLength(300)
  @Matches(SAFE_AUDIO_URL_REGEX, { message: SAFE_AUDIO_URL_MSG })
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  categoryId!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameVi!: string;

  @TrimString()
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  categoryId?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameEn?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nameVi?: string;

  @IsOptional()
  @TrimString()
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  topicId!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  word!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  phoneticIpa!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  partOfSpeech!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  meaningVi!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  explanationVi!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleVi!: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(300)
  @Matches(SAFE_AUDIO_URL_REGEX, { message: SAFE_AUDIO_URL_MSG })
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  topicId?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  word?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  phoneticIpa?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  partOfSpeech?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(250)
  meaningVi?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(800)
  explanationVi?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleEn?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  exampleVi?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @MaxLength(300)
  @Matches(SAFE_AUDIO_URL_REGEX, { message: SAFE_AUDIO_URL_MSG })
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  label!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  structure!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleVi!: string;
}

export class GrammarUsageInputDto {
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(600)
  detailVi!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  exampleVi!: string;
}

export class GrammarMistakeInputDto {
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  wrongEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  rightEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  noteVi!: string;
}

export class CreateGrammarLessonDto {
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  groupId!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleEn!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleVi!: string;

  @IsEnum(EnglishLevel)
  level!: EnglishLevel;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  summaryVi!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GrammarFormulaInputDto)
  formulas!: GrammarFormulaInputDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GrammarUsageInputDto)
  usages!: GrammarUsageInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  groupId?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleEn?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  titleVi?: string;

  @IsOptional()
  @IsEnum(EnglishLevel)
  level?: EnglishLevel;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  summaryVi?: string;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Bài học phải có ít nhất 1 công thức ngữ pháp.' })
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GrammarFormulaInputDto)
  formulas?: GrammarFormulaInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'Bài học phải có ít nhất 1 cách dùng ngữ pháp.' })
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => GrammarUsageInputDto)
  usages?: GrammarUsageInputDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  lessonId!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  code!: string;

  @IsEnum(GrammarExerciseType)
  questionType!: GrammarExerciseType;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  promptVi!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  sentenceEn!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  options?: string[];

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  correctAnswer!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  acceptedAnswers?: string[];

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  explanationVi!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  relatedRuleVi!: string;

  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  extraExampleEn!: string;

  @TrimString()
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
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  lessonId?: string;

  @IsOptional()
  @IsEnum(GrammarExerciseType)
  questionType?: GrammarExerciseType;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  promptVi?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  sentenceEn?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  correctAnswer?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  acceptedAnswers?: string[];

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  explanationVi?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  relatedRuleVi?: string;

  @IsOptional()
  @TrimString()
  @IsString()
  @IsNotEmpty()
  @MaxLength(400)
  extraExampleEn?: string;

  @IsOptional()
  @TrimString()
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

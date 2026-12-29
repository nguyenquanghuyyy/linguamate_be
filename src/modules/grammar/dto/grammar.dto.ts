import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class GrammarAnswerItemDto {
  @IsString()
  @IsNotEmpty({ message: 'Thiếu mã câu hỏi ngữ pháp.' })
  @MaxLength(64)
  exerciseId!: string;

  @IsString()
  @MaxLength(300)
  userAnswer!: string;
}

export class SubmitGrammarLessonDto {
  @IsArray({ message: 'Danh sách câu trả lời không hợp lệ.' })
  @ArrayMinSize(1, { message: 'Vui lòng trả lời ít nhất 1 câu hỏi.' })
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => GrammarAnswerItemDto)
  answers!: GrammarAnswerItemDto[];
}

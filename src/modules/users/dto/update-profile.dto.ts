import { EnglishLevel } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../../../common/decorators/trim-string.decorator';

export class UpdateProfileDto {
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Họ tên phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự.' })
  fullName?: string;

  @IsOptional()
  @IsEnum(EnglishLevel, {
    message:
      'Trình độ tiếng Anh phải là một trong: BEGINNER, ELEMENTARY, INTERMEDIATE, UPPER_INTERMEDIATE.',
  })
  englishLevel?: EnglishLevel;

  @IsOptional()
  @TrimString()
  @IsString({ message: 'Mục tiêu học phải là chuỗi ký tự.' })
  @MaxLength(300, { message: 'Mục tiêu học tối đa 300 ký tự.' })
  learningGoal?: string;
}

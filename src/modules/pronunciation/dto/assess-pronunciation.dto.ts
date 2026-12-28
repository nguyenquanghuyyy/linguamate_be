import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AssessPronunciationDto {
  @IsString({ message: 'Mã định danh câu mẫu phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'Vui lòng chọn câu mẫu cần đánh giá phát âm.' })
  @MaxLength(64, { message: 'Mã câu mẫu không hợp lệ.' })
  sentenceId!: string;
}

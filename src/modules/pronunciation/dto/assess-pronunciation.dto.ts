import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { TrimString } from '../../../common/decorators/trim-string.decorator';

export class AssessPronunciationDto {
  @TrimString()
  @IsString({ message: 'Mã định danh câu mẫu phải là chuỗi ký tự.' })
  @IsNotEmpty({ message: 'Vui lòng chọn câu mẫu cần đánh giá phát âm.' })
  @MaxLength(64, { message: 'Mã câu mẫu không hợp lệ.' })
  sentenceId!: string;
}

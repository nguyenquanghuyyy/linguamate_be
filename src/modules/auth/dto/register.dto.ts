import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TrimString } from '../../../common/decorators/trim-string.decorator';

export class RegisterDto {
  @IsOptional()
  @TrimString()
  @IsString({ message: 'Họ tên phải là chuỗi ký tự.' })
  @MaxLength(100, { message: 'Họ tên tối đa 100 ký tự.' })
  fullName?: string;

  @TrimString()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(255, { message: 'Email tối đa 255 ký tự.' })
  email!: string;

  @IsString({ message: 'Mật khẩu không hợp lệ.' })
  @MinLength(8, { message: 'Mật khẩu phải có ít nhất 8 ký tự.' })
  @MaxLength(72, { message: 'Mật khẩu tối đa 72 ký tự.' })
  @Matches(/^(?!\s)(?=.*[A-Za-z])(?=.*\d).+(?<!\s)$/, {
    message:
      'Mật khẩu phải chứa ít nhất 1 chữ cái, 1 chữ số và không có khoảng trắng ở đầu hoặc cuối.',
  })
  password!: string;
}

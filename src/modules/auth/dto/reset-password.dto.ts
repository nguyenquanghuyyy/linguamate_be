import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TrimString } from '../../../common/decorators/trim-string.decorator';

export class ResetPasswordDto {
  @TrimString()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(255, { message: 'Email tối đa 255 ký tự.' })
  email!: string;

  @TrimString()
  @IsString({ message: 'Mã OTP không hợp lệ.' })
  @Matches(/^\d{6}$/, {
    message: 'Mã xác thực OTP phải gồm đúng 6 chữ số.',
  })
  otp!: string;

  @IsString({ message: 'Mật khẩu mới không hợp lệ.' })
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' })
  @MaxLength(72, { message: 'Mật khẩu mới tối đa 72 ký tự.' })
  @Matches(/^(?!\s)(?=.*[A-Za-z])(?=.*\d).+(?<!\s)$/, {
    message:
      'Mật khẩu mới phải chứa ít nhất 1 chữ cái, 1 chữ số và không có khoảng trắng ở đầu hoặc cuối.',
  })
  newPassword!: string;
}

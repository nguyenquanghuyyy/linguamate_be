import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';
import { TrimString } from '../../../common/decorators/trim-string.decorator';

export class VerifyResetOtpDto {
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
}

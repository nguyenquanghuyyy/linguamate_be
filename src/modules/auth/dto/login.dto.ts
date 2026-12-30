import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { TrimString } from '../../../common/decorators/trim-string.decorator';

export class LoginDto {
  @TrimString()
  @IsEmail({}, { message: 'Email không đúng định dạng.' })
  @MaxLength(255, { message: 'Email tối đa 255 ký tự.' })
  email!: string;

  @IsString({ message: 'Vui lòng nhập mật khẩu.' })
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu.' })
  @MaxLength(72, { message: 'Mật khẩu không hợp lệ.' })
  password!: string;
}

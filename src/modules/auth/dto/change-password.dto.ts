import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString({ message: 'Vui lòng nhập mật khẩu hiện tại.' })
  @MinLength(1, { message: 'Vui lòng nhập mật khẩu hiện tại.' })
  @MaxLength(72, { message: 'Mật khẩu hiện tại không hợp lệ.' })
  currentPassword!: string;

  @IsString({ message: 'Mật khẩu mới không hợp lệ.' })
  @MinLength(8, { message: 'Mật khẩu mới phải có ít nhất 8 ký tự.' })
  @MaxLength(72, { message: 'Mật khẩu mới tối đa 72 ký tự.' })
  @Matches(/^(?!\s)(?=.*[A-Za-z])(?=.*\d).+(?<!\s)$/, {
    message:
      'Mật khẩu mới phải chứa ít nhất 1 chữ cái, 1 chữ số và không có khoảng trắng ở đầu hoặc cuối.',
  })
  newPassword!: string;
}

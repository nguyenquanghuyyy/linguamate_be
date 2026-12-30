import { Transform } from 'class-transformer';

/**
 * Chuẩn hóa cắt khoảng trắng đầu/cuối trước khi chạy các validator (@IsNotEmpty, @MaxLength, ...).
 * Ngăn chặn chuỗi chỉ toàn dấu cách ("   ") lọt qua @IsNotEmpty() và ghi rỗng vào Database.
 */
export function TrimString(): PropertyDecorator {
  return Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
}

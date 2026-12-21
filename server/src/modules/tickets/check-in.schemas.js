import { z } from 'zod';

// Mã QR chỉ chứa tickets.code (32 ký tự hex thường). Người dùng có thể nhập tay
// kèm khoảng trắng hoặc chữ hoa nên chuẩn hoá trước khi tra cứu.
export const checkInSchema = z.object({
  code: z
    .string({ error: 'Vui lòng nhập mã vé.' })
    .trim()
    .min(1, { error: 'Vui lòng nhập mã vé.' })
    .max(100, { error: 'Mã vé quá dài.' })
    .transform((value) => value.toLowerCase()),
});

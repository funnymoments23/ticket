import { AppError } from './errors/app-error.js';

// Kiểm tra dữ liệu đầu vào bằng một schema zod. Sai thì ném 422 kèm danh sách
// { field, message } để giao diện hiển thị lỗi ngay tại từng ô nhập.
export function parseInput(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;

  const details = result.error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
  throw new AppError(422, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', details);
}

import { AppError } from './errors/app-error.js';

// Mã trên đường dẫn phải là số nguyên dương vừa với kiểu INT của PostgreSQL;
// sai dạng thì coi như bản ghi không tồn tại.
export function positiveIntParam(value, what) {
  if (!/^[1-9]\d{0,8}$/.test(value)) {
    throw new AppError(404, 'NOT_FOUND', `Không tìm thấy ${what}.`);
  }
  return Number(value);
}

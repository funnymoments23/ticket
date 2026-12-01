// Lỗi nghiệp vụ có chủ đích: middleware xử lý lỗi đổi nó thành
// { error: { code, message, details? } } với đúng mã trạng thái HTTP.
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

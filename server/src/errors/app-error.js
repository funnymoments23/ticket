// Lỗi nghiệp vụ có chủ đích: middleware xử lý lỗi đổi nó thành
// { error: { code, message } } với đúng mã trạng thái HTTP.
export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

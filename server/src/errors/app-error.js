// Lỗi nghiệp vụ có chủ đích: middleware xử lý lỗi đổi nó thành
// { error: { code, message, details? } } với đúng mã trạng thái HTTP.
export class AppError extends Error {
  constructor(status, code, message, details, extra) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
    // Trường bổ sung đi kèm lỗi, ví dụ thời điểm khi vé đã được check-in.
    this.extra = extra;
  }
}

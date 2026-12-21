import { AppError } from '../errors/app-error.js';

export function notFound(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Không tìm thấy đường dẫn này.'));
}

export function createErrorHandler({ logError = console.error } = {}) {
  // Express nhận diện middleware lỗi qua đúng bốn tham số.
  // oxlint-disable-next-line no-unused-vars
  return function errorHandler(err, req, res, next) {
    if (err instanceof AppError) {
      return sendError(res, err.status, err.code, err.message, err.details, err.extra);
    }

    if (err?.type === 'entity.parse.failed') {
      return sendError(res, 422, 'VALIDATION_ERROR', 'Dữ liệu gửi lên không phải JSON hợp lệ.');
    }

    logError(err);
    return sendError(res, 500, 'INTERNAL_ERROR', 'Đã có lỗi xảy ra, vui lòng thử lại.');
  };
}

function sendError(res, status, code, message, details, extra) {
  res.status(status).json({
    error: { ...extra, code, message, ...(details && { details }) },
  });
}

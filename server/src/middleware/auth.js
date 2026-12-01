import { AppError } from '../errors/app-error.js';
import { TOKEN_COOKIE, verifyToken } from '../modules/identity/token.js';

// Gắn req.user = { id, role } từ cookie; không hợp lệ thì trả 401.
export function requireAuth(req, res, next) {
  const user = verifyToken(req.cookies?.[TOKEN_COOKIE]);
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Bạn cần đăng nhập để tiếp tục.');
  }
  req.user = user;
  next();
}

// Dùng sau requireAuth: chỉ cho các vai trò được liệt kê đi tiếp.
export function requireRole(...roles) {
  return function checkRole(req, res, next) {
    if (!roles.includes(req.user?.role)) {
      throw new AppError(403, 'FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.');
    }
    next();
  };
}

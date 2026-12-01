import jwt from 'jsonwebtoken';
import { config } from '../../config.js';

export const TOKEN_COOKIE = 'token';

const cookieOptions = {
  httpOnly: true,
  // Lax: trình duyệt không gửi cookie theo yêu cầu POST từ trang khác (chặn CSRF),
  // nhưng vẫn gửi khi VNPay chuyển hướng người dùng quay lại.
  sameSite: 'lax',
  secure: config.cookieSecure,
  path: '/',
};

export function signToken(user) {
  return jwt.sign({ role: user.role }, config.jwtSecret, {
    subject: String(user.id),
    expiresIn: config.sessionSeconds,
  });
}

// Trả { id, role } nếu token hợp lệ và còn hạn, ngược lại trả null.
export function verifyToken(token) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    return { id: Number(payload.sub), role: payload.role };
  } catch {
    return null;
  }
}

export function setTokenCookie(res, user) {
  res.cookie(TOKEN_COOKIE, signToken(user), {
    ...cookieOptions,
    maxAge: config.sessionSeconds * 1000,
  });
}

export function clearTokenCookie(res) {
  res.clearCookie(TOKEN_COOKIE, cookieOptions);
}

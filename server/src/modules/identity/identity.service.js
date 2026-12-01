import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { hashPassword, verifyPassword } from './password.js';

// Chỉ những trường này được trả ra ngoài; password_hash không bao giờ rời khỏi service.
export function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    organizationName: user.organizationName,
  };
}

export async function register({ email, password, fullName, role, organizationName }) {
  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        fullName,
        role,
        organizationName: role === 'ORGANIZER' ? organizationName : null,
      },
    });
    return toPublicUser(user);
  } catch (err) {
    // P2002: vi phạm unique trên cột email. Dựa vào cơ sở dữ liệu thay vì kiểm tra trước
    // để hai yêu cầu đăng ký đồng thời không cùng lọt qua.
    if (err.code === 'P2002') {
      throw new AppError(409, 'EMAIL_TAKEN', 'Email này đã được đăng ký.');
    }
    throw err;
  }
}

let dummyHash;

export async function login({ email, password }) {
  const user = await prisma.user.findUnique({ where: { email } });

  // Email không tồn tại vẫn so khớp với một chuỗi băm giả, để thời gian phản hồi
  // không tiết lộ email nào đã đăng ký.
  dummyHash ??= hashPassword('khong-phai-mat-khau-that');
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));

  if (!user || !passwordOk) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
  }
  return toPublicUser(user);
}

export async function getCurrentUser(id) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Bạn cần đăng nhập để tiếp tục.');
  }
  return toPublicUser(user);
}

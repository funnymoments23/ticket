import { config } from '../src/config.js';
import { hashPassword } from '../src/modules/identity/password.js';

// Tạo tài khoản admin nếu chưa có. Chạy lại nhiều lần không tạo trùng
// và không ghi đè mật khẩu admin đã đổi.
export async function seedAdmin(prisma, { email, password }) {
  const normalizedEmail = email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) return existing;

  return prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash: await hashPassword(password),
      fullName: 'Quản trị viên',
      role: 'ADMIN',
    },
  });
}

if (import.meta.main) {
  const { prisma } = await import('../src/db.js');
  try {
    const admin = await seedAdmin(prisma, {
      email: config.adminEmail,
      password: config.adminPassword,
    });
    console.log(`Tài khoản admin: ${admin.email}`);
  } finally {
    await prisma.$disconnect();
  }
}

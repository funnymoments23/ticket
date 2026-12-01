// Mọi biến môi trường được đọc ở đây, không nơi nào khác đọc process.env.
export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? '',
  // Tài khoản admin do lệnh seed tạo. Giá trị mặc định chỉ dành cho máy cá nhân.
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@ticket.local',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin123456',
};

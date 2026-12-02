import path from 'node:path';

// Mọi biến môi trường được đọc ở đây, không nơi nào khác đọc process.env.
export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? '',

  // Khoá ký JWT. Giá trị mặc định chỉ dành cho máy cá nhân; ai biết khoá này
  // đều giả mạo được phiên đăng nhập của bất kỳ tài khoản nào.
  jwtSecret: process.env.JWT_SECRET ?? 'chi-dung-tren-may-ca-nhan',
  sessionSeconds: 7 * 24 * 60 * 60,
  // Bật khi chạy sau HTTPS để cookie chỉ được gửi qua kết nối mã hoá.
  cookieSecure: process.env.COOKIE_SECURE === 'true',

  // Thư mục lưu ảnh người dùng tải lên, được phục vụ công khai tại /uploads.
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? 'uploads'),

  // Tài khoản admin do lệnh seed tạo. Giá trị mặc định chỉ dành cho máy cá nhân.
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@ticket.local',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin123456',
};

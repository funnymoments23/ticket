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

  // Trang tài liệu API (/api/docs) mặc định chỉ bật ngoài production.
  docsEnabled:
    process.env.DOCS_ENABLED !== undefined
      ? process.env.DOCS_ENABLED === 'true'
      : process.env.NODE_ENV !== 'production',

  // Tài khoản admin do lệnh seed tạo. Giá trị mặc định chỉ dành cho máy cá nhân.
  adminEmail: process.env.ADMIN_EMAIL ?? 'admin@ticket.local',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin123456',

  // Thông tin merchant VNPay sandbox, lấy trong email VNPay gửi sau khi đăng ký.
  // Không có giá trị mặc định: thiếu khoá bí mật thì mọi kết quả thanh toán đều bị từ chối.
  vnpTmnCode: process.env.VNP_TMN_CODE ?? '',
  vnpHashSecret: process.env.VNP_HASH_SECRET ?? '',
  vnpUrl: process.env.VNP_URL ?? 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',

  // Địa chỉ giao diện người dùng thấy trên trình duyệt. Mặc định là Vite dev; trong Docker là cổng 8080.
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',
  // VNPay chuyển trình duyệt về đây sau khi thanh toán. Đi qua cùng origin với giao diện
  // (Vite và nginx đều chuyển /api sang server), nên không cần URL công khai.
  get vnpReturnUrl() {
    return process.env.VNP_RETURN_URL ?? `${this.appUrl}/api/payments/vnpay/return`;
  },
};

import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { buildPaymentUrl } from './vnpay.js';

// URL thanh toán VNPay cho một đơn đang giữ chỗ của người mua. Đơn của người khác coi như không tồn tại.
export async function createPaymentUrl(userId, orderId, ipAddr, now = new Date()) {
  if (!config.vnpTmnCode || !config.vnpHashSecret) {
    throw new Error('Chưa cấu hình VNP_TMN_CODE và VNP_HASH_SECRET.');
  }

  const order = await prisma.order.findFirst({ where: { id: orderId, userId } });
  if (!order) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy đơn hàng.');
  if (order.status !== 'PENDING') {
    throw new AppError(409, 'INVALID_STATE', 'Chỉ thanh toán được đơn đang giữ chỗ.');
  }
  // Tác vụ quét chạy 30 giây một lần nên đơn quá hạn có thể vẫn là PENDING.
  if (order.expiresAt <= now) {
    throw new AppError(410, 'ORDER_EXPIRED', 'Đơn đã hết thời gian giữ vé. Hãy đặt đơn mới.');
  }

  return buildPaymentUrl({
    baseUrl: config.vnpUrl,
    tmnCode: config.vnpTmnCode,
    secret: config.vnpHashSecret,
    returnUrl: config.vnpReturnUrl,
    order,
    ipAddr,
    now,
  });
}

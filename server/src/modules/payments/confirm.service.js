import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config.js';
import { prisma } from '../../db.js';
import { readAvailability } from '../orders/inventory.js';
import { closePendingOrder, retakeTickets } from '../orders/order.service.js';
import { emitAvailability } from '../realtime/socket.js';
import { verifySignature } from './vnpay.js';

// Kết quả xác nhận một lần VNPay báo về. IPN và Return URL đổi kết quả này
// thành câu trả lời riêng của mình (mục 6.3 của spec).
export const Outcome = {
  INVALID_SIGNATURE: 'INVALID_SIGNATURE',
  INVALID_REQUEST: 'INVALID_REQUEST',
  ORDER_NOT_FOUND: 'ORDER_NOT_FOUND',
  INVALID_AMOUNT: 'INVALID_AMOUNT',
  // Lần báo này đã được xử lý trước đó, hoặc không còn gì để làm.
  ALREADY_CONFIRMED: 'ALREADY_CONFIRMED',
  PAID: 'PAID',
  FAILED: 'FAILED',
  LATE_PAYMENT: 'LATE_PAYMENT',
};

const TX_OPTIONS = { maxWait: 10_000, timeout: 10_000 };

// Chỉ kiểm tra những trường dùng đến; chữ ký đã đảm bảo dữ liệu do VNPay gửi.
const vnpayResultSchema = z.object({
  vnp_TxnRef: z.string().min(1),
  vnp_Amount: z.string().regex(/^\d{1,15}$/),
  vnp_ResponseCode: z.string(),
  vnp_TransactionStatus: z.string().optional(),
  vnp_TransactionNo: z.string().optional(),
});

// Chuỗi ngẫu nhiên 128 bit, là nội dung mã QR (mục 6.4 của spec).
function newTicketCode() {
  return randomBytes(16).toString('hex');
}

async function issueTickets(tx, order) {
  const items = await tx.orderItem.findMany({ where: { orderId: order.id }, orderBy: { ticketTypeId: 'asc' } });
  const data = items.flatMap((item) =>
    Array.from({ length: item.quantity }, () => ({
      code: newTicketCode(),
      orderId: order.id,
      ticketTypeId: item.ticketTypeId,
      eventId: order.eventId,
    })),
  );
  await tx.ticket.createMany({ data });
}

// Xác nhận kết quả thanh toán VNPay gửi về. Gọi lặp bao nhiêu lần cũng an toàn:
// dòng đơn bị khoá trong suốt transaction, nên IPN, Return URL và tác vụ hết hạn
// chạm cùng một đơn thì xếp hàng lần lượt, và chỉ lần đầu đổi được trạng thái.
export async function confirmVnpayPayment(params, { secret = config.vnpHashSecret, log = console.warn } = {}) {
  if (!verifySignature(params, secret)) return { outcome: Outcome.INVALID_SIGNATURE };

  const parsed = vnpayResultSchema.safeParse(params);
  if (!parsed.success) return { outcome: Outcome.INVALID_REQUEST };
  const result = parsed.data;

  const order = await prisma.order.findUnique({ where: { code: result.vnp_TxnRef } });
  if (!order) return { outcome: Outcome.ORDER_NOT_FOUND };
  // VNPay gửi số tiền nhân 100 (mục 6.3 của spec).
  if (Number(result.vnp_Amount) !== order.totalAmount * 100) {
    return { outcome: Outcome.INVALID_AMOUNT, orderId: order.id };
  }

  const succeeded = result.vnp_ResponseCode === '00' && (result.vnp_TransactionStatus ?? '00') === '00';
  // Giao dịch bị huỷ thì VNPay gửi vnp_TransactionNo = 0; chỉ lưu mã của giao dịch thành công,
  // vì cột này unique và dùng để chống ghi trùng.
  const providerTxnNo = succeeded && result.vnp_TransactionNo && result.vnp_TransactionNo !== '0' ? result.vnp_TransactionNo : null;

  const outcome = await prisma.$transaction(async (tx) => {
    const [{ status }] = await tx.$queryRaw`SELECT status::text AS status FROM orders WHERE id = ${order.id} FOR UPDATE`;

    if (providerTxnNo && (await tx.payment.findUnique({ where: { providerTxnNo } }))) {
      return { outcome: Outcome.ALREADY_CONFIRMED };
    }

    const recordPayment = (paymentStatus) =>
      tx.payment.create({
        data: {
          orderId: order.id,
          provider: 'VNPAY',
          amount: order.totalAmount,
          status: paymentStatus,
          providerTxnNo,
          responseCode: result.vnp_ResponseCode,
          rawPayload: { ...params },
        },
      });

    if (!succeeded) {
      // Đơn đã kết thúc (đã trả tiền, hết hạn, đã huỷ) thì báo thất bại không còn ý nghĩa gì.
      const closed = await closePendingOrder(tx, order.id, 'CANCELLED');
      if (!closed) return { outcome: Outcome.ALREADY_CONFIRMED };
      await recordPayment('FAILED');
      return { outcome: Outcome.FAILED, availability: closed.availability };
    }

    if (status === 'PENDING') {
      await tx.order.update({ where: { id: order.id }, data: { status: 'PAID', paidAt: new Date() } });
      await recordPayment('SUCCESS');
      await issueTickets(tx, order);
      return { outcome: Outcome.PAID };
    }

    if (status === 'EXPIRED' || status === 'CANCELLED') {
      // Tiền đã bị trừ nhưng vé đã về kho: thử giữ lại vé (mục 6.3 của spec).
      // Không hoàn tiền tự động.
      await recordPayment('SUCCESS');
      if (await retakeTickets(tx, order)) {
        await tx.order.update({ where: { id: order.id }, data: { status: 'PAID', paidAt: new Date() } });
        await issueTickets(tx, order);
        const items = await tx.orderItem.findMany({ where: { orderId: order.id }, select: { ticketTypeId: true } });
        const availability = await readAvailability(tx, items.map((item) => item.ticketTypeId));
        return { outcome: Outcome.PAID, availability };
      }
      await tx.order.update({ where: { id: order.id }, data: { status: 'LATE_PAYMENT', paidAt: new Date() } });
      return { outcome: Outcome.LATE_PAYMENT };
    }

    // PAID hoặc LATE_PAYMENT mà nhận thêm một giao dịch thành công khác: khách bị trừ tiền hai lần.
    log(`[payments] Đơn ${order.code} đã ${status} nhưng nhận thêm giao dịch VNPay ${providerTxnNo ?? '(không mã)'}, cần kiểm tra tay.`);
    return { outcome: Outcome.ALREADY_CONFIRMED };
  }, TX_OPTIONS);

  emitAvailability(order.eventId, outcome.availability ?? []);
  if (outcome.outcome === Outcome.LATE_PAYMENT) {
    log(`[payments] Đơn ${order.code} thanh toán sau khi hết hạn và không còn đủ vé: LATE_PAYMENT, cần xử lý tay.`);
  }
  return { outcome: outcome.outcome, orderId: order.id };
}

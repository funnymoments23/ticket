import { config } from '../../config.js';
import { positiveIntParam } from '../../params.js';
import { confirmVnpayPayment, Outcome } from './confirm.service.js';
import * as paymentService from './payment.service.js';

// Câu trả lời VNPay chờ ở IPN. VNPay chỉ đọc RspCode: 00 và 02 thì thôi gọi lại,
// mã khác thì gọi lại vài lần nữa.
const IPN_RESPONSES = {
  [Outcome.PAID]: { RspCode: '00', Message: 'Confirm Success' },
  [Outcome.FAILED]: { RspCode: '00', Message: 'Confirm Success' },
  [Outcome.LATE_PAYMENT]: { RspCode: '00', Message: 'Confirm Success' },
  [Outcome.ALREADY_CONFIRMED]: { RspCode: '02', Message: 'Order already confirmed' },
  [Outcome.ORDER_NOT_FOUND]: { RspCode: '01', Message: 'Order not found' },
  [Outcome.INVALID_AMOUNT]: { RspCode: '04', Message: 'Invalid amount' },
  [Outcome.INVALID_SIGNATURE]: { RspCode: '97', Message: 'Invalid Checksum' },
  [Outcome.INVALID_REQUEST]: { RspCode: '99', Message: 'Invalid request' },
};

// GET /payments/vnpay/ipn: server VNPay gọi sang. Luôn trả 200 kèm JSON theo định dạng VNPay,
// kể cả khi lỗi, vì VNPay không đọc định dạng lỗi chung của API.
export async function vnpayIpn(req, res) {
  try {
    const { outcome } = await confirmVnpayPayment(req.query);
    res.json(IPN_RESPONSES[outcome]);
  } catch (err) {
    console.error(err);
    res.json({ RspCode: '99', Message: 'Unknown error' });
  }
}

// VNPay yêu cầu địa chỉ IPv4 hoặc IPv6 của người mua; bỏ tiền tố IPv4-mapped của Node.
function clientIp(req) {
  return (req.ip ?? '127.0.0.1').replace(/^::ffff:/, '');
}

// POST /orders/:id/pay: trả URL để giao diện chuyển người mua sang trang thanh toán VNPay.
export async function pay(req, res) {
  const orderId = positiveIntParam(req.params.id, 'đơn hàng');
  res.json({ paymentUrl: await paymentService.createPaymentUrl(req.user.id, orderId, clientIp(req)) });
}

// GET /payments/vnpay/return: trình duyệt người mua được VNPay chuyển về đây. Xác nhận bằng cùng
// hàm với IPN rồi chuyển sang trang đơn hàng. Trang đó tự hỏi lại máy chủ trạng thái thật của đơn,
// không tin tham số `payment` trên URL (mục 6.3 của spec).
export async function vnpayReturn(req, res) {
  let result;
  try {
    result = await confirmVnpayPayment(req.query);
  } catch (err) {
    console.error(err);
    result = { outcome: 'ERROR' };
  }
  const target = result.orderId ? `/don-hang/${result.orderId}` : '/don-hang';
  res.redirect(303, `${config.appUrl}${target}?payment=${result.outcome.toLowerCase()}`);
}

import { createHmac, timingSafeEqual } from 'node:crypto';

// Ký và kiểm tra chữ ký theo VNPay API 2.1.0 (HMAC-SHA512).
// Chuỗi ký: các tham số vnp_* xếp theo tên tăng dần, mỗi cặp "tên=giá trị" mã hoá kiểu
// form (khoảng trắng thành "+"), nối với nhau bằng "&". Cách mã hoá này phải khớp đúng
// với code mẫu của VNPay, lệch một ký tự là chữ ký sai.

const SIGNATURE_FIELDS = ['vnp_SecureHash', 'vnp_SecureHashType'];

function encode(value) {
  return encodeURIComponent(value).replace(/%20/g, '+');
}

export function signData(params) {
  return Object.keys(params)
    .filter((key) => !SIGNATURE_FIELDS.includes(key) && params[key] !== '' && params[key] != null)
    .sort()
    .map((key) => `${encode(key)}=${encode(String(params[key]))}`)
    .join('&');
}

export function sign(params, secret) {
  return createHmac('sha512', secret).update(signData(params), 'utf8').digest('hex');
}

// Thời gian theo định dạng VNPay: yyyyMMddHHmmss theo giờ Việt Nam (GMT+7), bất kể múi giờ của server.
export function formatVnpDate(date) {
  const vn = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return vn.toISOString().replace(/\D/g, '').slice(0, 14);
}

// Dựng URL chuyển người mua sang trang thanh toán VNPay (mục 6.3 của spec).
export function buildPaymentUrl({ baseUrl, tmnCode, secret, returnUrl, order, ipAddr, now = new Date() }) {
  const params = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: tmnCode,
    // VNPay tính tiền theo đơn vị nhỏ nhất: VND nhân 100.
    vnp_Amount: String(order.totalAmount * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: order.code,
    // VNPay khuyên viết tiếng Việt không dấu, không ký tự đặc biệt.
    vnp_OrderInfo: `Thanh toan don ${order.code}`,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: returnUrl,
    vnp_IpAddr: ipAddr,
    vnp_CreateDate: formatVnpDate(now),
    // VNPay tự từ chối thanh toán sau lúc này, nên không ai trả tiền cho đơn đã hết giữ chỗ.
    vnp_ExpireDate: formatVnpDate(order.expiresAt),
  };
  return `${baseUrl}?${signData(params)}&vnp_SecureHash=${sign(params, secret)}`;
}

// Kiểm tra chữ ký của tham số VNPay gửi về (query của Return URL hoặc IPN).
// Thiếu khoá bí mật thì luôn trả false: ký bằng khoá rỗng thì ai cũng giả mạo được.
export function verifySignature(params, secret) {
  if (!secret) return false;

  const received = params.vnp_SecureHash;
  // Tham số lặp tên (?a=1&a=2) thành mảng: không phải thứ VNPay gửi, coi như giả mạo.
  if (typeof received !== 'string' || Object.values(params).some((value) => typeof value !== 'string')) {
    return false;
  }

  const expected = Buffer.from(sign(params, secret), 'hex');
  const actual = Buffer.from(received.toLowerCase(), 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

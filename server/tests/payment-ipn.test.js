import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { expireOverdueOrders } from '../src/modules/orders/order.service.js';
import { formatVnpDate, sign, verifySignature } from '../src/modules/payments/vnpay.js';
import { prisma, resetDb } from './helpers/db.js';
import { availableOf, createEvent, createUser, placeOrder } from './helpers/orders.js';

const app = createApp();

let organizer;
let buyer;
let event;
let vip;
let standard;
let warn;

// Tham số giống hệt VNPay gửi sang IPN, ký bằng khoá kiểm thử.
function ipnParams(order, overrides = {}) {
  const params = {
    vnp_TmnCode: 'TESTCODE',
    vnp_Amount: String(order.totalAmount * 100),
    vnp_BankCode: 'NCB',
    vnp_BankTranNo: 'VNP14000001',
    vnp_CardType: 'ATM',
    vnp_OrderInfo: `Thanh toan don ${order.code}`,
    vnp_PayDate: '20261204103000',
    vnp_ResponseCode: '00',
    vnp_TransactionNo: '14000001',
    vnp_TransactionStatus: '00',
    vnp_TxnRef: order.code,
    ...overrides,
  };
  return { ...params, vnp_SecureHashType: 'HmacSHA512', vnp_SecureHash: sign(params, config.vnpHashSecret) };
}

function ipn(params) {
  return request(app).get('/api/payments/vnpay/ipn').query(params);
}

const FAILED = { vnp_ResponseCode: '24', vnp_TransactionStatus: '02', vnp_TransactionNo: '0' };

async function hold(user, items) {
  const res = await placeOrder(app, user, event.id, items);
  expect(res.status).toBe(201);
  return res.body.order;
}

function orderOf(orderId) {
  return prisma.order.findUnique({ where: { id: orderId } });
}

function ticketsOf(orderId) {
  return prisma.ticket.findMany({ where: { orderId }, orderBy: { id: 'asc' } });
}

function makeOverdue(orderId) {
  return prisma.order.update({ where: { id: orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
}

beforeEach(async () => {
  await resetDb();
  organizer = await createUser('ORGANIZER');
  buyer = await createUser('BUYER');
  event = await createEvent(organizer.id, {
    ticketTypes: [
      { name: 'VIP', quantityTotal: 5, price: 500_000 },
      { name: 'Thường', quantityTotal: 100, price: 150_000 },
    ],
  });
  [vip, standard] = event.ticketTypes;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());
afterAll(() => prisma.$disconnect());

describe('GET /api/payments/vnpay/ipn', () => {
  it('thanh toán thành công: đơn PAID, ghi payments, phát hành mỗi vé một dòng tickets', async () => {
    const order = await hold(buyer, [
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 3 },
    ]);

    const res = await ipn(ipnParams(order));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });

    const paid = await orderOf(order.id);
    expect(paid.status).toBe('PAID');
    expect(paid.paidAt).not.toBeNull();

    const tickets = await ticketsOf(order.id);
    expect(tickets).toHaveLength(5);
    expect(tickets.filter((t) => t.ticketTypeId === vip.id)).toHaveLength(2);
    expect(tickets.every((t) => /^[0-9a-f]{32}$/.test(t.code) && t.eventId === event.id)).toBe(true);
    expect(new Set(tickets.map((t) => t.code)).size).toBe(5);

    const payments = await prisma.payment.findMany({ where: { orderId: order.id } });
    expect(payments).toEqual([
      expect.objectContaining({
        provider: 'VNPAY',
        amount: 1_450_000,
        status: 'SUCCESS',
        providerTxnNo: '14000001',
        responseCode: '00',
        rawPayload: expect.objectContaining({ vnp_TxnRef: order.code }),
      }),
    ]);

    // Vé đã bị trừ lúc giữ chỗ; thanh toán không trừ thêm.
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([3, 97]);
  });

  it('VNPay gọi lại lần nữa: trả 02, không tạo thêm vé hay thanh toán', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    const params = ipnParams(order);
    await ipn(params);

    const again = await ipn(params);

    expect(again.body).toEqual({ RspCode: '02', Message: 'Order already confirmed' });
    expect(await ticketsOf(order.id)).toHaveLength(2);
    expect(await prisma.payment.count()).toBe(1);
  });

  it('nhiều lần gọi đồng thời: đúng một lần xác nhận, vé chỉ phát hành một lần', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 3 }]);
    const params = ipnParams(order);

    const responses = await Promise.all(Array.from({ length: 6 }, () => ipn(params)));

    expect(responses.map((r) => r.body.RspCode).sort()).toEqual(['00', '02', '02', '02', '02', '02']);
    expect(await ticketsOf(order.id)).toHaveLength(3);
    expect(await prisma.payment.count()).toBe(1);
  });

  it('sai chữ ký: trả 97 và không đổi gì', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);

    const forged = { ...ipnParams(order), vnp_SecureHash: 'ab'.repeat(64) };
    const tampered = { ...ipnParams(order, FAILED), vnp_ResponseCode: '00', vnp_TransactionStatus: '00' };
    const unsigned = { vnp_TxnRef: order.code, vnp_Amount: String(order.totalAmount * 100), vnp_ResponseCode: '00' };

    for (const params of [forged, tampered, unsigned, {}]) {
      expect((await ipn(params)).body).toEqual({ RspCode: '97', Message: 'Invalid Checksum' });
    }
    expect((await orderOf(order.id)).status).toBe('PENDING');
    expect(await prisma.payment.count()).toBe(0);
  });

  it('số tiền không khớp đơn dù chữ ký đúng: trả 04 và không đổi gì', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);

    const res = await ipn(ipnParams(order, { vnp_Amount: String(order.totalAmount) }));

    expect(res.body).toEqual({ RspCode: '04', Message: 'Invalid amount' });
    expect((await orderOf(order.id)).status).toBe('PENDING');
    expect(await ticketsOf(order.id)).toHaveLength(0);
  });

  it('mã đơn không tồn tại: trả 01', async () => {
    const res = await ipn(ipnParams({ code: 'KHONGCO', totalAmount: 10_000 }));

    expect(res.body).toEqual({ RspCode: '01', Message: 'Order not found' });
  });

  it('thanh toán thất bại: đơn CANCELLED và vé về kho, gọi lại thì trả 02 và không trả vé lần nữa', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 4 }]);
    expect(await availableOf(vip.id)).toBe(1);

    const res = await ipn(ipnParams(order, FAILED));

    expect(res.body).toEqual({ RspCode: '00', Message: 'Confirm Success' });
    expect((await orderOf(order.id)).status).toBe('CANCELLED');
    expect(await availableOf(vip.id)).toBe(5);
    expect(await prisma.payment.findFirst()).toMatchObject({ status: 'FAILED', responseCode: '24', providerTxnNo: null });

    const again = await ipn(ipnParams(order, FAILED));
    expect(again.body.RspCode).toBe('02');
    expect(await availableOf(vip.id)).toBe(5);
    expect(await prisma.payment.count()).toBe(1);
  });

  it('báo thất bại đến sau khi đơn đã PAID: trả 02, đơn vẫn PAID', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    await ipn(ipnParams(order));

    const res = await ipn(ipnParams(order, FAILED));

    expect(res.body.RspCode).toBe('02');
    expect((await orderOf(order.id)).status).toBe('PAID');
    expect(await availableOf(vip.id)).toBe(4);
  });

  it('đơn đã hết hạn nhưng còn vé: giữ lại vé, đơn PAID', async () => {
    const order = await hold(buyer, [
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 1 },
    ]);
    await makeOverdue(order.id);
    await expireOverdueOrders();
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([5, 100]);

    const res = await ipn(ipnParams(order));

    expect(res.body.RspCode).toBe('00');
    expect((await orderOf(order.id)).status).toBe('PAID');
    expect(await ticketsOf(order.id)).toHaveLength(3);
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([3, 99]);
  });

  it('đơn đã hết hạn và không còn đủ vé: LATE_PAYMENT, không trừ dở hạng nào, ghi log', async () => {
    const order = await hold(buyer, [
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 1 },
    ]);
    await makeOverdue(order.id);
    await expireOverdueOrders();
    // Người khác mua hết vé VIP; vé Thường vẫn còn.
    await hold(await createUser('BUYER', 2), [{ ticketTypeId: vip.id, quantity: 5 }]);

    const res = await ipn(ipnParams(order));

    expect(res.body.RspCode).toBe('00');
    expect((await orderOf(order.id)).status).toBe('LATE_PAYMENT');
    expect(await ticketsOf(order.id)).toHaveLength(0);
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([0, 100]);
    expect(await prisma.payment.findFirst({ where: { orderId: order.id } })).toMatchObject({ status: 'SUCCESS' });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('LATE_PAYMENT'));

    expect((await ipn(ipnParams(order))).body.RspCode).toBe('02');
  });

  it('IPN và tác vụ hết hạn cùng chạm một đơn quá hạn: đơn PAID và số vé còn lại đúng', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    await makeOverdue(order.id);

    const [res] = await Promise.all([ipn(ipnParams(order)), expireOverdueOrders()]);

    expect(res.body.RspCode).toBe('00');
    expect((await orderOf(order.id)).status).toBe('PAID');
    expect(await ticketsOf(order.id)).toHaveLength(2);
    expect(await availableOf(vip.id)).toBe(3);
  });

  it('thanh toán thành công cho đơn người mua vừa tự huỷ: giữ lại vé, đơn PAID', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    await request(app).post(`/api/orders/${order.id}/cancel`).set('Cookie', buyer.cookie);

    const res = await ipn(ipnParams(order));

    expect(res.body.RspCode).toBe('00');
    expect((await orderOf(order.id)).status).toBe('PAID');
    expect(await availableOf(vip.id)).toBe(4);
  });
});

describe('POST /api/orders/:id/pay', () => {
  function pay(user, orderId) {
    return request(app).post(`/api/orders/${orderId}/pay`).set('Cookie', user.cookie);
  }

  it('trả URL thanh toán sandbox, ký đúng, đủ tham số theo mục 6.3', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);

    const res = await pay(buyer, order.id);

    expect(res.status).toBe(200);
    const url = new URL(res.body.paymentUrl);
    expect(`${url.origin}${url.pathname}`).toBe(config.vnpUrl);
    const params = Object.fromEntries(url.searchParams);
    expect(params).toMatchObject({
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: 'TESTCODE',
      vnp_Amount: '100000000',
      vnp_CurrCode: 'VND',
      vnp_TxnRef: order.code,
      vnp_ReturnUrl: 'http://localhost:5173/api/payments/vnpay/return',
    });
    expect(params.vnp_CreateDate).toMatch(/^\d{14}$/);
    expect(params.vnp_ExpireDate).toBe(formatVnpDate(new Date(order.expiresAt)));
    // Cùng cách đọc tham số với Express, nên server của chính mình phải nhận chữ ký này là hợp lệ.
    expect(verifySignature(params, config.vnpHashSecret)).toBe(true);
  });

  it('đơn quá hạn mà chưa được quét: 410 ORDER_EXPIRED', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    await makeOverdue(order.id);

    const res = await pay(buyer, order.id);

    expect(res.status).toBe(410);
    expect(res.body.error.code).toBe('ORDER_EXPIRED');
  });

  it('đơn không còn PENDING: 409 INVALID_STATE', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    await request(app).post(`/api/orders/${order.id}/cancel`).set('Cookie', buyer.cookie);

    const res = await pay(buyer, order.id);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });

  it('đơn của người khác: 404; chưa đăng nhập: 401; sai vai trò: 403', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);

    expect((await pay(await createUser('BUYER', 2), order.id)).status).toBe(404);
    expect((await request(app).post(`/api/orders/${order.id}/pay`)).status).toBe(401);
    expect((await pay(organizer, order.id)).status).toBe(403);
  });
});

describe('GET /api/payments/vnpay/return', () => {
  function back(params) {
    return request(app).get('/api/payments/vnpay/return').query(params);
  }

  it('thanh toán thành công: xác nhận đơn rồi chuyển về trang đơn hàng', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);

    const res = await back(ipnParams(order));

    expect(res.status).toBe(303);
    expect(res.headers.location).toBe(`http://localhost:5173/don-hang/${order.id}?payment=paid`);
    expect((await orderOf(order.id)).status).toBe('PAID');
    expect(await ticketsOf(order.id)).toHaveLength(2);
  });

  it('IPN đã xác nhận trước: Return URL không phát hành thêm vé', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    const params = ipnParams(order);
    await ipn(params);

    const res = await back(params);

    expect(res.headers.location).toBe(`http://localhost:5173/don-hang/${order.id}?payment=already_confirmed`);
    expect(await ticketsOf(order.id)).toHaveLength(2);
  });

  it('sai chữ ký: không đổi đơn, chuyển về danh sách đơn', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);

    const res = await back({ ...ipnParams(order), vnp_SecureHash: 'ab'.repeat(64) });

    expect(res.headers.location).toBe('http://localhost:5173/don-hang?payment=invalid_signature');
    expect((await orderOf(order.id)).status).toBe('PENDING');
  });
});

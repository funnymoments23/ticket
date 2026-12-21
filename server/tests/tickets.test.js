import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { expireOverdueOrders } from '../src/modules/orders/order.service.js';
import { sign } from '../src/modules/payments/vnpay.js';
import { prisma, resetDb } from './helpers/db.js';
import { cancelOrder, createEvent, createUser, placeOrder } from './helpers/orders.js';

const app = createApp();

let organizer;
let buyer;
let event;
let vip;
let standard;

// Tham số VNPay gửi sang IPN cho một đơn thanh toán thành công, ký bằng khoá kiểm thử.
function ipnParams(order) {
  const txnSuffix = String(14_000_000 + order.id);
  const params = {
    vnp_TmnCode: 'TESTCODE',
    vnp_Amount: String(order.totalAmount * 100),
    vnp_BankCode: 'NCB',
    vnp_BankTranNo: `VNP${txnSuffix}`,
    vnp_CardType: 'ATM',
    vnp_OrderInfo: `Thanh toan don ${order.code}`,
    vnp_PayDate: '20261204103000',
    vnp_ResponseCode: '00',
    vnp_TransactionNo: txnSuffix,
    vnp_TransactionStatus: '00',
    vnp_TxnRef: order.code,
  };
  return { ...params, vnp_SecureHashType: 'HmacSHA512', vnp_SecureHash: sign(params, config.vnpHashSecret) };
}

async function hold(user, items) {
  const res = await placeOrder(app, user, event.id, items);
  expect(res.status).toBe(201);
  return res.body.order;
}

async function pay(user, items) {
  const order = await hold(user, items);
  const res = await request(app).get('/api/payments/vnpay/ipn').query(ipnParams(order));
  expect(res.status).toBe(200);
  expect(res.body.RspCode).toBe('00');
  return order;
}

function getTickets(user) {
  return request(app).get('/api/tickets').set('Cookie', user.cookie);
}

beforeEach(async () => {
  await resetDb();
  organizer = await createUser('ORGANIZER');
  buyer = await createUser('BUYER');
  event = await createEvent(organizer.id, {
    ticketTypes: [
      { name: 'VIP', quantityTotal: 5, price: 500_000 },
      { name: 'Thường', quantityTotal: 10, price: 150_000 },
    ],
  });
  [vip, standard] = event.ticketTypes;
});
afterAll(() => prisma.$disconnect());

describe('GET /api/tickets', () => {
  it('người mua nhận đúng vé của mình sau khi thanh toán, kèm sự kiện và hạng vé', async () => {
    const order = await pay(buyer, [
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 1 },
    ]);

    const res = await getTickets(buyer);

    expect(res.status).toBe(200);
    expect(res.body.tickets).toHaveLength(3);

    const rows = await prisma.ticket.findMany({ where: { orderId: order.id }, orderBy: { id: 'asc' } });
    expect(res.body.tickets.map((ticket) => ticket.id)).toEqual(rows.map((row) => row.id));
    expect(res.body.tickets.map((ticket) => ticket.code)).toEqual(rows.map((row) => row.code));
    expect(res.body.tickets.every((ticket) => /^[0-9a-f]{32}$/.test(ticket.code))).toBe(true);
    expect(new Set(res.body.tickets.map((ticket) => ticket.code)).size).toBe(3);

    expect(res.body.tickets.filter((ticket) => ticket.ticketType.name === 'VIP')).toHaveLength(2);
    expect(res.body.tickets.filter((ticket) => ticket.ticketType.name === 'Thường')).toHaveLength(1);

    for (const ticket of res.body.tickets) {
      expect(ticket.checkedInAt).toBeNull();
      expect(ticket.event).toEqual({
        id: event.id,
        title: event.title,
        venue: event.venue,
        startAt: event.startAt.toISOString(),
        endAt: event.endAt.toISOString(),
      });
      expect(ticket.ticketType).toEqual({
        id: expect.any(Number),
        name: expect.stringMatching(/^(VIP|Thường)$/),
      });
      expect(ticket.order).toEqual({ id: order.id, code: order.code });
      // Không lộ người check-in hay các cột nội bộ khác.
      expect(Object.keys(ticket).sort()).toEqual(['checkedInAt', 'code', 'event', 'id', 'order', 'ticketType']);
    }
  });

  it('không thấy vé của người khác', async () => {
    const otherBuyer = await createUser('BUYER', 2);
    const emptyBuyer = await createUser('BUYER', 3);
    await pay(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    await pay(otherBuyer, [{ ticketTypeId: standard.id, quantity: 1 }]);

    const mine = await getTickets(buyer);
    const theirs = await getTickets(otherBuyer);
    const empty = await getTickets(emptyBuyer);

    expect(mine.body.tickets).toHaveLength(2);
    expect(mine.body.tickets.every((ticket) => ticket.ticketType.name === 'VIP')).toBe(true);
    expect(theirs.body.tickets).toHaveLength(1);
    expect(theirs.body.tickets[0].ticketType.name).toBe('Thường');
    expect(empty.body.tickets).toEqual([]);

    const myCodes = new Set(mine.body.tickets.map((ticket) => ticket.code));
    expect(theirs.body.tickets.every((ticket) => !myCodes.has(ticket.code))).toBe(true);
  });

  it('đơn chưa thanh toán, đã huỷ hoặc đã hết hạn không có vé', async () => {
    const pending = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    expect((await getTickets(buyer)).body.tickets).toEqual([]);

    await cancelOrder(app, buyer, pending.id);
    expect((await getTickets(buyer)).body.tickets).toEqual([]);

    await hold(buyer, [{ ticketTypeId: standard.id, quantity: 1 }]);
    await prisma.order.updateMany({ where: { status: 'PENDING' }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await expireOverdueOrders()).toBe(1);
    expect((await getTickets(buyer)).body.tickets).toEqual([]);
  });

  it('vé đã check-in vẫn hiện trong danh sách kèm thời điểm', async () => {
    await pay(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    const checkedInAt = new Date('2026-12-20T03:00:00.000Z');
    await prisma.ticket.updateMany({ data: { checkedInAt } });

    const res = await getTickets(buyer);

    expect(res.status).toBe(200);
    expect(res.body.tickets).toHaveLength(1);
    expect(res.body.tickets[0].checkedInAt).toBe(checkedInAt.toISOString());
  });

  it('khách chưa đăng nhập bị từ chối 401, nhà tổ chức và quản trị viên bị từ chối 403', async () => {
    const admin = await createUser('ADMIN');

    expect((await request(app).get('/api/tickets')).status).toBe(401);
    expect((await getTickets(organizer)).status).toBe(403);
    expect((await getTickets(admin)).status).toBe(403);
  });
});

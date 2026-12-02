import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';
import { availableOf, cancelOrder, createEvent, createUser, placeOrder } from './helpers/orders.js';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const app = createApp();

let organizer;
let buyer;
let event;
let vip;
let standard;

function items(...pairs) {
  return pairs.map(([ticketType, quantity]) => ({ ticketTypeId: ticketType.id, quantity }));
}

beforeEach(async () => {
  await resetDb();
  organizer = await createUser('ORGANIZER');
  buyer = await createUser('BUYER');
  event = await createEvent(organizer.id, {
    ticketTypes: [
      { name: 'VIP', price: 500_000, quantityTotal: 5 },
      { name: 'Thường', price: 150_000, quantityTotal: 100 },
    ],
  });
  [vip, standard] = event.ticketTypes;
});
afterAll(() => prisma.$disconnect());

describe('quyền truy cập đơn hàng', () => {
  it('khách chưa đăng nhập bị từ chối 401', async () => {
    const responses = await Promise.all([
      request(app).post('/api/orders').send({ eventId: event.id, items: items([vip, 1]) }),
      request(app).get('/api/orders'),
      request(app).get('/api/orders/1'),
      request(app).post('/api/orders/1/cancel'),
    ]);

    expect(responses.map((res) => res.status)).toEqual([401, 401, 401, 401]);
    expect(await availableOf(vip.id)).toBe(5);
  });

  it('nhà tổ chức và admin không đặt được vé (403)', async () => {
    const admin = await createUser('ADMIN');

    for (const user of [organizer, admin]) {
      const res = await placeOrder(app, user, event.id, items([vip, 1]));
      expect(res.status).toBe(403);
    }
    expect(await prisma.order.count()).toBe(0);
  });

  it('đơn của người khác được coi như không tồn tại: không xem, không huỷ được', async () => {
    const created = await placeOrder(app, buyer, event.id, items([vip, 2]));
    const other = await createUser('BUYER', 2);

    const get = await request(app).get(`/api/orders/${created.body.order.id}`).set('Cookie', other.cookie);
    const cancel = await cancelOrder(app, other, created.body.order.id);
    const list = await request(app).get('/api/orders').set('Cookie', other.cookie);

    expect([get.status, cancel.status]).toEqual([404, 404]);
    expect(list.body.orders).toEqual([]);
    expect(await availableOf(vip.id)).toBe(3);
  });
});

describe('POST /api/orders', () => {
  it('giữ vé: tạo đơn PENDING hết hạn sau 10 phút, chốt giá và trừ số vé còn lại', async () => {
    const before = Date.now();
    const res = await placeOrder(app, buyer, event.id, items([standard, 3], [vip, 2]));

    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({
      status: 'PENDING',
      totalAmount: 2 * 500_000 + 3 * 150_000,
      paidAt: null,
      event: { id: event.id, title: 'Đêm nhạc mùa đông' },
      items: [
        { ticketTypeId: vip.id, name: 'VIP', quantity: 2, unitPrice: 500_000 },
        { ticketTypeId: standard.id, name: 'Thường', quantity: 3, unitPrice: 150_000 },
      ],
    });
    expect(res.body.order.code).toMatch(/^[0-9A-Z]{16}$/);
    const expiresIn = new Date(res.body.order.expiresAt).getTime() - before;
    expect(expiresIn).toBeGreaterThanOrEqual(10 * MINUTE);
    expect(expiresIn).toBeLessThan(10 * MINUTE + 5000);
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([3, 97]);
  });

  it('hết vé trả 409 SOLD_OUT và không trừ hạng vé nào trong đơn', async () => {
    const res = await placeOrder(app, buyer, event.id, items([standard, 2], [vip, 6]));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SOLD_OUT');
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([5, 100]);
    expect(await prisma.order.count()).toBe(0);
  });

  it('đơn giữ chỗ thứ hai cho cùng sự kiện trả 409 HOLD_EXISTS', async () => {
    await placeOrder(app, buyer, event.id, items([vip, 1]));

    const res = await placeOrder(app, buyer, event.id, items([standard, 1]));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('HOLD_EXISTS');
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([4, 100]);
  });

  it('vẫn giữ được vé ở sự kiện khác khi đang có đơn giữ chỗ', async () => {
    const otherEvent = await createEvent(organizer.id, { title: 'Sự kiện khác' });
    await placeOrder(app, buyer, event.id, items([vip, 1]));

    const res = await placeOrder(app, buyer, otherEvent.id, items([otherEvent.ticketTypes[0], 1]));

    expect(res.status).toBe(201);
  });

  it('đơn cũ đã quá hạn mà chưa được quét thì không chặn đơn mới, và vé cũ về kho', async () => {
    const old = await placeOrder(app, buyer, event.id, items([vip, 2]));
    await prisma.order.update({ where: { id: old.body.order.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await placeOrder(app, buyer, event.id, items([vip, 1]));

    expect(res.status).toBe(201);
    expect((await prisma.order.findUnique({ where: { id: old.body.order.id } })).status).toBe('EXPIRED');
    expect(await availableOf(vip.id)).toBe(4);
  });

  it('sự kiện chưa duyệt hoặc không tồn tại trả 404', async () => {
    const draft = await createEvent(organizer.id, { status: 'DRAFT' });

    const hidden = await placeOrder(app, buyer, draft.id, items([draft.ticketTypes[0], 1]));
    const missing = await placeOrder(app, buyer, 999_999, items([vip, 1]));

    expect([hidden.status, missing.status]).toEqual([404, 404]);
    expect(await availableOf(draft.ticketTypes[0].id)).toBe(100);
  });

  it('hạng vé của sự kiện khác trả 404 và không bị trừ', async () => {
    const otherEvent = await createEvent(organizer.id, { title: 'Sự kiện khác' });
    const foreign = otherEvent.ticketTypes[0];

    const res = await placeOrder(app, buyer, event.id, items([vip, 1], [foreign, 1]));

    expect(res.status).toBe(404);
    expect([await availableOf(vip.id), await availableOf(foreign.id)]).toEqual([5, 100]);
  });

  it('hạng vé chưa mở bán hoặc đã đóng bán trả 409 INVALID_STATE', async () => {
    const timed = await createEvent(organizer.id, {
      ticketTypes: [
        { name: 'Sắp mở', saleStartAt: new Date(Date.now() + HOUR) },
        { name: 'Đã đóng', saleEndAt: new Date(Date.now() - HOUR) },
      ],
    });
    const [upcoming, closed] = timed.ticketTypes;

    const early = await placeOrder(app, buyer, timed.id, items([upcoming, 1]));
    const late = await placeOrder(app, buyer, timed.id, items([closed, 1]));

    expect([early.status, late.status]).toEqual([409, 409]);
    expect([early.body.error.code, late.body.error.code]).toEqual(['INVALID_STATE', 'INVALID_STATE']);
    expect([await availableOf(upcoming.id), await availableOf(closed.id)]).toEqual([100, 100]);
  });

  it('sự kiện đã bắt đầu thì không đặt được vé nữa', async () => {
    const started = await createEvent(organizer.id, {
      startAt: new Date(Date.now() - HOUR),
      endAt: new Date(Date.now() + HOUR),
    });

    const res = await placeOrder(app, buyer, started.id, items([started.ticketTypes[0], 1]));

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });

  it.each([
    ['thiếu eventId', (e, t) => ({ items: [{ ticketTypeId: t.id, quantity: 1 }] }), 'eventId'],
    ['không có hạng vé nào', (e) => ({ eventId: e.id, items: [] }), 'items'],
    ['số lượng bằng 0', (e, t) => ({ eventId: e.id, items: [{ ticketTypeId: t.id, quantity: 0 }] }), 'items.0.quantity'],
    ['số lượng âm', (e, t) => ({ eventId: e.id, items: [{ ticketTypeId: t.id, quantity: -2 }] }), 'items.0.quantity'],
    ['số lượng lẻ', (e, t) => ({ eventId: e.id, items: [{ ticketTypeId: t.id, quantity: 1.5 }] }), 'items.0.quantity'],
    ['số lượng là chuỗi', (e, t) => ({ eventId: e.id, items: [{ ticketTypeId: t.id, quantity: '2' }] }), 'items.0.quantity'],
    [
      'lặp lại một hạng vé',
      (e, t) => ({ eventId: e.id, items: [{ ticketTypeId: t.id, quantity: 1 }, { ticketTypeId: t.id, quantity: 1 }] }),
      'items',
    ],
  ])('dữ liệu sai (%s) trả 422', async (label, body, field) => {
    const res = await request(app).post('/api/orders').set('Cookie', buyer.cookie).send(body(event, standard));

    expect(res.status).toBe(422);
    expect(res.body.error.details.map((detail) => detail.field)).toContain(field);
    expect(await availableOf(standard.id)).toBe(100);
  });

  it('quá 10 vé một đơn trả 422, kể cả khi chia ra nhiều hạng vé', async () => {
    const single = await placeOrder(app, buyer, event.id, items([standard, 11]));
    const split = await placeOrder(app, buyer, event.id, items([standard, 8], [vip, 3]));
    const exact = await placeOrder(app, buyer, event.id, items([standard, 8], [vip, 2]));

    expect([single.status, split.status, exact.status]).toEqual([422, 422, 201]);
  });
});

describe('POST /api/orders/:id/cancel', () => {
  it('huỷ đơn đang giữ chỗ: đơn chuyển CANCELLED và vé về kho', async () => {
    const created = await placeOrder(app, buyer, event.id, items([vip, 2], [standard, 3]));

    const res = await cancelOrder(app, buyer, created.body.order.id);

    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('CANCELLED');
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([5, 100]);
  });

  it('huỷ lần hai trả 409 INVALID_STATE và không trả vé thêm lần nữa', async () => {
    const created = await placeOrder(app, buyer, event.id, items([vip, 2]));
    await cancelOrder(app, buyer, created.body.order.id);
    // Người khác giữ lại đúng số vé vừa được trả; nếu lần huỷ thứ hai trả vé nữa thì available sẽ lệch.
    const other = await createUser('BUYER', 2);
    await placeOrder(app, other, event.id, items([vip, 5]));

    const res = await cancelOrder(app, buyer, created.body.order.id);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
    expect(await availableOf(vip.id)).toBe(0);
  });

  it.each(['PAID', 'EXPIRED', 'LATE_PAYMENT'])('không huỷ được đơn %s', async (status) => {
    const created = await placeOrder(app, buyer, event.id, items([vip, 2]));
    await prisma.order.update({ where: { id: created.body.order.id }, data: { status } });

    const res = await cancelOrder(app, buyer, created.body.order.id);

    expect(res.status).toBe(409);
    expect(await availableOf(vip.id)).toBe(3);
  });

  it('huỷ xong thì giữ lại được vé cho cùng sự kiện', async () => {
    const created = await placeOrder(app, buyer, event.id, items([vip, 5]));
    await cancelOrder(app, buyer, created.body.order.id);

    const res = await placeOrder(app, buyer, event.id, items([vip, 5]));

    expect(res.status).toBe(201);
    expect(await availableOf(vip.id)).toBe(0);
  });

  it('mã đơn không tồn tại hoặc sai dạng trả 404', async () => {
    const missing = await cancelOrder(app, buyer, 999_999);
    const malformed = await cancelOrder(app, buyer, 'abc');

    expect([missing.status, malformed.status]).toEqual([404, 404]);
  });
});

describe('GET /api/orders', () => {
  it('trả đơn của tôi, mới nhất trước, và xem được chi tiết từng đơn', async () => {
    const otherEvent = await createEvent(organizer.id, { title: 'Sự kiện khác' });
    const first = await placeOrder(app, buyer, event.id, items([vip, 1]));
    const second = await placeOrder(app, buyer, otherEvent.id, items([otherEvent.ticketTypes[0], 2]));

    const list = await request(app).get('/api/orders').set('Cookie', buyer.cookie);
    const detail = await request(app).get(`/api/orders/${first.body.order.id}`).set('Cookie', buyer.cookie);

    expect(list.status).toBe(200);
    expect(list.body.orders.map((order) => order.id)).toEqual([second.body.order.id, first.body.order.id]);
    expect(detail.status).toBe(200);
    expect(detail.body.order).toEqual(first.body.order);
  });
});

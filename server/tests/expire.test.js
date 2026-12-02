import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { startExpireOrdersJob } from '../src/jobs/expire-orders.js';
import { expireOverdueOrders } from '../src/modules/orders/order.service.js';
import { prisma, resetDb } from './helpers/db.js';
import { availableOf, cancelOrder, createEvent, createUser, placeOrder } from './helpers/orders.js';

const MINUTE = 60 * 1000;
const app = createApp();

let organizer;
let buyer;
let event;
let vip;
let standard;

async function hold(user, items) {
  const res = await placeOrder(app, user, event.id, items);
  expect(res.status).toBe(201);
  return res.body.order;
}

// Lùi hạn giữ chỗ về quá khứ, như thể 10 phút đã trôi qua.
function makeOverdue(orderId) {
  return prisma.order.update({ where: { id: orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });
}

async function statusOf(orderId) {
  return (await prisma.order.findUnique({ where: { id: orderId } })).status;
}

beforeEach(async () => {
  await resetDb();
  organizer = await createUser('ORGANIZER');
  buyer = await createUser('BUYER');
  event = await createEvent(organizer.id, {
    ticketTypes: [
      { name: 'VIP', quantityTotal: 5 },
      { name: 'Thường', quantityTotal: 100 },
    ],
  });
  [vip, standard] = event.ticketTypes;
});
afterAll(() => prisma.$disconnect());

describe('expireOverdueOrders', () => {
  it('đơn quá hạn chuyển EXPIRED và vé về kho đúng số lượng', async () => {
    const order = await hold(buyer, [
      { ticketTypeId: vip.id, quantity: 2 },
      { ticketTypeId: standard.id, quantity: 3 },
    ]);
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([3, 97]);
    await makeOverdue(order.id);

    const expired = await expireOverdueOrders();

    expect(expired).toBe(1);
    expect(await statusOf(order.id)).toBe('EXPIRED');
    expect([await availableOf(vip.id), await availableOf(standard.id)]).toEqual([5, 100]);
  });

  it('đơn còn hạn không bị đụng tới', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);

    const expired = await expireOverdueOrders();

    expect(expired).toBe(0);
    expect(await statusOf(order.id)).toBe('PENDING');
    expect(await availableOf(vip.id)).toBe(3);
  });

  it('hết hạn đúng tại thời điểm expires_at: trước đó 1 giây thì chưa, 10 phút sau khi đặt thì có', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    const expiresAt = new Date(order.expiresAt);

    expect(await expireOverdueOrders(new Date(expiresAt.getTime() - 1000))).toBe(0);
    expect(await statusOf(order.id)).toBe('PENDING');

    expect(await expireOverdueOrders(new Date(new Date(order.createdAt).getTime() + 10 * MINUTE + 1000))).toBe(1);
    expect(await statusOf(order.id)).toBe('EXPIRED');
  });

  it('chạy hai lần liên tiếp không trả vé hai lần', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    await makeOverdue(order.id);

    expect(await expireOverdueOrders()).toBe(1);
    // Người khác giữ lại toàn bộ vé; nếu lượt quét sau trả vé lần nữa thì available sẽ lệch khỏi 0.
    await hold(await createUser('BUYER', 2), [{ ticketTypeId: vip.id, quantity: 5 }]);
    expect(await expireOverdueOrders()).toBe(0);

    expect(await availableOf(vip.id)).toBe(0);
  });

  it('nhiều lượt quét chạy chồng lên nhau vẫn chỉ trả vé một lần', async () => {
    const buyers = await Promise.all([2, 3, 4].map((i) => createUser('BUYER', i)));
    for (const user of [buyer, ...buyers]) {
      const order = await hold(user, [{ ticketTypeId: standard.id, quantity: 5 }]);
      await makeOverdue(order.id);
    }
    expect(await availableOf(standard.id)).toBe(80);

    const counts = await Promise.all(Array.from({ length: 8 }, () => expireOverdueOrders()));

    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(4);
    expect(await availableOf(standard.id)).toBe(100);
    expect(await prisma.order.count({ where: { status: 'EXPIRED' } })).toBe(4);
  });

  it('huỷ và hết hạn cùng lúc trên một đơn: chỉ một bên thắng, vé về kho một lần', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 4 }]);
    await makeOverdue(order.id);

    const [cancel, expired] = await Promise.all([cancelOrder(app, buyer, order.id), expireOverdueOrders()]);

    expect([cancel.status === 200, expired === 1].filter(Boolean)).toHaveLength(1);
    expect(['CANCELLED', 'EXPIRED']).toContain(await statusOf(order.id));
    expect(await availableOf(vip.id)).toBe(5);
  });

  it.each(['PAID', 'CANCELLED', 'LATE_PAYMENT'])('không đụng tới đơn %s dù đã quá hạn', async (status) => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    await prisma.order.update({ where: { id: order.id }, data: { status, expiresAt: new Date(Date.now() - 1000) } });

    expect(await expireOverdueOrders()).toBe(0);

    expect(await statusOf(order.id)).toBe(status);
    expect(await availableOf(vip.id)).toBe(3);
  });

  it('sau khi đơn hết hạn, người mua thấy EXPIRED, không huỷ được nữa và đặt lại được', async () => {
    const order = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 5 }]);
    await makeOverdue(order.id);
    await expireOverdueOrders();

    const detail = await request(app).get(`/api/orders/${order.id}`).set('Cookie', buyer.cookie);
    const cancel = await cancelOrder(app, buyer, order.id);
    const again = await placeOrder(app, buyer, event.id, [{ ticketTypeId: vip.id, quantity: 5 }]);

    expect(detail.body.order.status).toBe('EXPIRED');
    expect(cancel.status).toBe(409);
    expect(again.status).toBe(201);
    expect(await availableOf(vip.id)).toBe(0);
  });
});

describe('startExpireOrdersJob', () => {
  it('tự quét theo chu kỳ, và dừng hẳn sau khi gọi stop', async () => {
    const errors = [];
    const first = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 2 }]);
    await makeOverdue(first.id);

    const stop = startExpireOrdersJob({ intervalMs: 20, logError: (err) => errors.push(err) });
    await expect.poll(() => statusOf(first.id), { timeout: 5000 }).toBe('EXPIRED');
    await stop();

    const second = await hold(buyer, [{ ticketTypeId: vip.id, quantity: 1 }]);
    await makeOverdue(second.id);
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(await statusOf(second.id)).toBe('PENDING');
    expect(await availableOf(vip.id)).toBe(4);
    expect(errors).toEqual([]);
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';
import { availableOf, cancelOrder, createBuyers, createEvent, createUser, placeOrder } from './helpers/orders.js';

// Lỗi 500 trong lúc tranh vé (deadlock, hết thời gian chờ) phải làm kiểm thử hỏng chứ không được bỏ qua.
const serverErrors = [];
const app = createApp({ logError: (err) => serverErrors.push(err) });

let organizer;

function countByStatus(responses) {
  const counts = {};
  for (const res of responses) {
    const key = res.status < 300 ? String(res.status) :`${res.status} ${res.body.error?.code}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

async function heldQuantity(ticketTypeId) {
  const { _sum } = await prisma.orderItem.aggregate({
    where: { ticketTypeId, order: { status: 'PENDING' } },
    _sum: { quantity: true },
  });
  return _sum.quantity ?? 0;
}

beforeEach(async () => {
  await resetDb();
  serverErrors.length = 0;
  organizer = await createUser('ORGANIZER');
});
afterAll(() => prisma.$disconnect());

describe('tranh vé đồng thời', () => {
  it('50 người cùng lúc tranh 10 vé: đúng 10 đơn thành công, available về 0', async () => {
    const event = await createEvent(organizer.id, { ticketTypes: [{ quantityTotal: 10 }] });
    const [type] = event.ticketTypes;
    const buyers = await createBuyers(50);

    const responses = await Promise.all(
      buyers.map((buyer) => placeOrder(app, buyer, event.id, [{ ticketTypeId: type.id, quantity: 1 }])),
    );

    expect(countByStatus(responses)).toEqual({ 201: 10, '409 SOLD_OUT': 40 });
    expect(serverErrors).toEqual([]);
    expect(await availableOf(type.id)).toBe(0);
    expect(await prisma.order.count({ where: { status: 'PENDING' } })).toBe(10);
    // Đơn bị từ chối không để lại dấu vết nào.
    expect(await prisma.order.count()).toBe(10);
    expect(await heldQuantity(type.id)).toBe(10);
  });

  it('mỗi người mua 3 vé trên kho 10 vé: chỉ 3 đơn thành công, còn dư 1 vé, không bao giờ âm', async () => {
    const event = await createEvent(organizer.id, { ticketTypes: [{ quantityTotal: 10 }] });
    const [type] = event.ticketTypes;
    const buyers = await createBuyers(50);

    const responses = await Promise.all(
      buyers.map((buyer) => placeOrder(app, buyer, event.id, [{ ticketTypeId: type.id, quantity: 3 }])),
    );

    expect(countByStatus(responses)).toEqual({ 201: 3, '409 SOLD_OUT': 47 });
    expect(serverErrors).toEqual([]);
    expect(await availableOf(type.id)).toBe(1);
    expect(await heldQuantity(type.id)).toBe(9);
  });

  it('đơn nhiều hạng vé gửi theo thứ tự ngược nhau không gây deadlock và không bán vượt', async () => {
    const event = await createEvent(organizer.id, { ticketTypes: [{ quantityTotal: 10 }, { quantityTotal: 10 }] });
    const [a, b] = event.ticketTypes;
    const buyers = await createBuyers(40);

    const responses = await Promise.all(
      buyers.map((buyer, i) => {
        const items = [
          { ticketTypeId: a.id, quantity: 1 },
          { ticketTypeId: b.id, quantity: 1 },
        ];
        return placeOrder(app, buyer, event.id, i % 2 === 0 ? items : items.reverse());
      }),
    );

    expect(countByStatus(responses)).toEqual({ 201: 10, '409 SOLD_OUT': 30 });
    expect(serverErrors).toEqual([]);
    expect([await availableOf(a.id), await availableOf(b.id)]).toEqual([0, 0]);
  });

  it('một người gửi 10 yêu cầu cùng lúc: chỉ một đơn giữ chỗ, vé chỉ bị trừ một lần', async () => {
    const event = await createEvent(organizer.id, { ticketTypes: [{ quantityTotal: 10 }] });
    const [type] = event.ticketTypes;
    const [buyer] = await createBuyers(1);

    const responses = await Promise.all(
      Array.from({ length: 10 }, () => placeOrder(app, buyer, event.id, [{ ticketTypeId: type.id, quantity: 1 }])),
    );

    expect(countByStatus(responses)).toEqual({ 201: 1, '409 HOLD_EXISTS': 9 });
    expect(serverErrors).toEqual([]);
    expect(await availableOf(type.id)).toBe(9);
    expect(await prisma.order.count()).toBe(1);
  });

  it('huỷ cùng một đơn 10 lần đồng thời: vé về kho đúng một lần', async () => {
    const event = await createEvent(organizer.id, { ticketTypes: [{ quantityTotal: 10 }] });
    const [type] = event.ticketTypes;
    const [buyer] = await createBuyers(1);
    const created = await placeOrder(app, buyer, event.id, [{ ticketTypeId: type.id, quantity: 4 }]);
    expect(await availableOf(type.id)).toBe(6);

    const responses = await Promise.all(Array.from({ length: 10 }, () => cancelOrder(app, buyer, created.body.order.id)));

    expect(countByStatus(responses)).toEqual({ 200: 1, '409 INVALID_STATE': 9 });
    expect(serverErrors).toEqual([]);
    expect(await availableOf(type.id)).toBe(10);
  });

  it('vé vừa được huỷ thì người khác giữ lại được ngay, tổng số vé không đổi', async () => {
    const event = await createEvent(organizer.id, { ticketTypes: [{ quantityTotal: 5 }] });
    const [type] = event.ticketTypes;
    const buyers = await createBuyers(30);
    const item = [{ ticketTypeId: type.id, quantity: 1 }];

    const first = await Promise.all(buyers.slice(0, 5).map((buyer) => placeOrder(app, buyer, event.id, item)));
    expect(countByStatus(first)).toEqual({ 201: 5 });

    // 5 người huỷ trong lúc 25 người khác đang tranh.
    const mixed = await Promise.all([
      ...first.map((res, i) => cancelOrder(app, buyers[i], res.body.order.id)),
      ...buyers.slice(5).map((buyer) => placeOrder(app, buyer, event.id, item)),
    ]);

    expect(serverErrors).toEqual([]);
    expect(mixed.slice(0, 5).map((res) => res.status)).toEqual([200, 200, 200, 200, 200]);
    const available = await availableOf(type.id);
    const held = await heldQuantity(type.id);
    expect(available).toBeGreaterThanOrEqual(0);
    expect(available + held).toBe(5);
    expect(await prisma.order.count({ where: { status: 'PENDING' } })).toBe(held);
  });
});

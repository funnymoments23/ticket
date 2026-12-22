import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';
import { createEvent, createUser } from './helpers/orders.js';

const serverErrors = [];
const app = createApp({ logError: (err) => serverErrors.push(err) });

let organizer;
let otherOrganizer;
let buyer;
let buyer2;
let event;
let vip;
let standard;
let free;

async function createOrder({
  eventId = event.id,
  userId = buyer.id,
  status = 'PAID',
  items,
  createdAt = new Date(),
  paidAt = status === 'PAID' ? new Date() : null,
}) {
  const resolvedItems = items ?? [{ ticketTypeId: vip.id, quantity: 1, unitPrice: vip.price }];
  const totalAmount = resolvedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  return prisma.order.create({
    data: {
      code: `ORD${randomBytes(8).toString('hex')}`,
      userId,
      eventId,
      status,
      totalAmount,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      paidAt,
      createdAt,
      items: {
        create: resolvedItems.map((item) => ({
          ticketTypeId: item.ticketTypeId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      },
    },
  });
}

async function addTickets(order, ticketTypeId, count, { checkedInAt } = {}) {
  const tickets = [];
  for (let i = 0; i < count; i += 1) {
    tickets.push(
      await prisma.ticket.create({
        data: {
          code: randomBytes(16).toString('hex'),
          orderId: order.id,
          ticketTypeId,
          eventId: order.eventId,
          checkedInAt,
          checkedInById: checkedInAt ? organizer.id : null,
        },
      }),
    );
  }
  return tickets;
}

function getResource(user, eventId, resource) {
  const req = request(app).get(`/api/organizer/events/${eventId}/${resource}`);
  return user ? req.set('Cookie', user.cookie) : req;
}

function checkIn(ticket) {
  return request(app)
    .post(`/api/organizer/events/${event.id}/check-in`)
    .set('Cookie', organizer.cookie)
    .send({ code: ticket.code });
}

beforeEach(async () => {
  await resetDb();
  serverErrors.length = 0;
  organizer = await createUser('ORGANIZER');
  otherOrganizer = await createUser('ORGANIZER', 2);
  buyer = await createUser('BUYER');
  buyer2 = await createUser('BUYER', 2);
  event = await createEvent(organizer.id, {
    ticketTypes: [
      { name: 'VIP', price: 500_000, quantityTotal: 20 },
      { name: 'Thường', price: 150_000, quantityTotal: 100 },
      { name: 'Ưu đãi', price: 50_000, quantityTotal: 10 },
    ],
  });
  [vip, standard, free] = event.ticketTypes;
});
afterAll(() => prisma.$disconnect());

describe('GET /api/organizer/events/:id/stats', () => {
  it('tính đúng vé đã bán, doanh thu, check-in theo hạng vé và chỉ tính đơn PAID', async () => {
    const paidA = await createOrder({
      items: [
        { ticketTypeId: vip.id, quantity: 2, unitPrice: 500_000 },
        { ticketTypeId: standard.id, quantity: 3, unitPrice: 150_000 },
      ],
    });
    const vipTickets = await addTickets(paidA, vip.id, 2);
    const standardTickets = await addTickets(paidA, standard.id, 3);

    const paidB = await createOrder({
      userId: buyer2.id,
      items: [{ ticketTypeId: vip.id, quantity: 1, unitPrice: 500_000 }],
    });
    await addTickets(paidB, vip.id, 1);

    expect((await checkIn(vipTickets[0])).status).toBe(200);
    expect((await checkIn(standardTickets[0])).status).toBe(200);

    // Các đơn chưa/không thanh toán thành công không được cộng vào thống kê.
    await createOrder({ status: 'PENDING', items: [{ ticketTypeId: vip.id, quantity: 4, unitPrice: 500_000 }] });
    await createOrder({ status: 'EXPIRED', items: [{ ticketTypeId: vip.id, quantity: 5, unitPrice: 500_000 }] });
    await createOrder({ status: 'CANCELLED', items: [{ ticketTypeId: vip.id, quantity: 6, unitPrice: 500_000 }] });
    await createOrder({
      status: 'LATE_PAYMENT',
      items: [{ ticketTypeId: vip.id, quantity: 7, unitPrice: 500_000 }],
    });

    // Đơn của sự kiện khác không được lẫn vào.
    const otherEvent = await createEvent(organizer.id, {
      title: 'Sự kiện khác',
      ticketTypes: [{ name: 'Khác', price: 100_000, quantityTotal: 10 }],
    });
    const [otherType] = otherEvent.ticketTypes;
    const otherOrder = await createOrder({
      eventId: otherEvent.id,
      items: [{ ticketTypeId: otherType.id, quantity: 9, unitPrice: 100_000 }],
    });
    await addTickets(otherOrder, otherType.id, 1, { checkedInAt: new Date() });

    const res = await getResource(organizer, event.id, 'stats');

    expect(res.status).toBe(200);
    expect(res.body.stats).toEqual({
      eventId: event.id,
      totals: { sold: 6, revenue: 1_950_000, checkedIn: 2 },
      ticketTypes: [
        {
          id: vip.id,
          name: 'VIP',
          price: 500_000,
          quantityTotal: 20,
          sold: 3,
          revenue: 1_500_000,
          checkedIn: 1,
        },
        {
          id: standard.id,
          name: 'Thường',
          price: 150_000,
          quantityTotal: 100,
          sold: 3,
          revenue: 450_000,
          checkedIn: 1,
        },
        {
          id: free.id,
          name: 'Ưu đãi',
          price: 50_000,
          quantityTotal: 10,
          sold: 0,
          revenue: 0,
          checkedIn: 0,
        },
      ],
    });
    expect(serverErrors).toEqual([]);
  });

  it('doanh thu dùng đơn giá đã ghi trên đơn, không dùng giá hiện tại của hạng vé', async () => {
    await createOrder({
      items: [{ ticketTypeId: standard.id, quantity: 2, unitPrice: 120_000 }],
    });

    const res = await getResource(organizer, event.id, 'stats');

    expect(res.status).toBe(200);
    expect(res.body.stats.ticketTypes[1]).toMatchObject({
      id: standard.id,
      price: 150_000,
      sold: 2,
      revenue: 240_000,
      checkedIn: 0,
    });
    expect(res.body.stats.totals).toEqual({ sold: 2, revenue: 240_000, checkedIn: 0 });
  });

  it('sự kiện chưa có đơn trả số 0 cho mọi hạng vé', async () => {
    const res = await getResource(organizer, event.id, 'stats');

    expect(res.status).toBe(200);
    expect(res.body.stats.totals).toEqual({ sold: 0, revenue: 0, checkedIn: 0 });
    expect(res.body.stats.ticketTypes).toEqual(
      event.ticketTypes.map((ticketType) => ({
        id: ticketType.id,
        name: ticketType.name,
        price: ticketType.price,
        quantityTotal: ticketType.quantityTotal,
        sold: 0,
        revenue: 0,
        checkedIn: 0,
      })),
    );
  });
});

describe('GET /api/organizer/events/:id/orders', () => {
  it('trả mọi đơn của sự kiện, mới nhất trước, kèm người mua và hạng vé', async () => {
    const paid = await createOrder({
      status: 'PAID',
      createdAt: new Date('2026-12-01T08:00:00.000Z'),
      paidAt: new Date('2026-12-01T08:02:00.000Z'),
      items: [
        { ticketTypeId: vip.id, quantity: 1, unitPrice: 500_000 },
        { ticketTypeId: standard.id, quantity: 2, unitPrice: 150_000 },
      ],
    });
    const pending = await createOrder({
      status: 'PENDING',
      createdAt: new Date('2026-12-02T08:00:00.000Z'),
      items: [{ ticketTypeId: standard.id, quantity: 1, unitPrice: 150_000 }],
    });
    const cancelled = await createOrder({
      status: 'CANCELLED',
      createdAt: new Date('2026-12-03T08:00:00.000Z'),
      userId: buyer2.id,
      items: [{ ticketTypeId: vip.id, quantity: 2, unitPrice: 500_000 }],
    });

    const otherEvent = await createEvent(organizer.id, {
      title: 'Sự kiện khác',
      ticketTypes: [{ name: 'Khác', price: 100_000, quantityTotal: 10 }],
    });
    const [otherType] = otherEvent.ticketTypes;
    const otherOrder = await createOrder({
      eventId: otherEvent.id,
      createdAt: new Date('2026-12-04T08:00:00.000Z'),
      items: [{ ticketTypeId: otherType.id, quantity: 1, unitPrice: 100_000 }],
    });

    const res = await getResource(organizer, event.id, 'orders');

    expect(res.status).toBe(200);
    expect(res.body.orders.map((order) => order.code)).toEqual([cancelled.code, pending.code, paid.code]);
    expect(res.body.orders.map((order) => order.code)).not.toContain(otherOrder.code);

    expect(res.body.orders[0]).toEqual({
      id: cancelled.id,
      code: cancelled.code,
      status: 'CANCELLED',
      totalAmount: 1_000_000,
      expiresAt: cancelled.expiresAt.toISOString(),
      paidAt: null,
      createdAt: '2026-12-03T08:00:00.000Z',
      buyer: { id: buyer2.id, fullName: buyer2.fullName, email: buyer2.email },
      items: [{ ticketTypeId: vip.id, name: 'VIP', quantity: 2, unitPrice: 500_000 }],
    });

    expect(res.body.orders[2]).toEqual({
      id: paid.id,
      code: paid.code,
      status: 'PAID',
      totalAmount: 800_000,
      expiresAt: paid.expiresAt.toISOString(),
      paidAt: '2026-12-01T08:02:00.000Z',
      createdAt: '2026-12-01T08:00:00.000Z',
      buyer: { id: buyer.id, fullName: buyer.fullName, email: buyer.email },
      items: [
        { ticketTypeId: vip.id, name: 'VIP', quantity: 1, unitPrice: 500_000 },
        { ticketTypeId: standard.id, name: 'Thường', quantity: 2, unitPrice: 150_000 },
      ],
    });
    expect(serverErrors).toEqual([]);
  });

  it('sự kiện chưa có đơn trả danh sách rỗng', async () => {
    const res = await getResource(organizer, event.id, 'orders');

    expect(res.status).toBe(200);
    expect(res.body.orders).toEqual([]);
  });
});

describe('quyền xem thống kê và đơn của nhà tổ chức', () => {
  it.each(['stats', 'orders'])(
    'nhà tổ chức khác nhận 404 và không dò được sự kiện (%s)',
    async (resource) => {
      const other = await getResource(otherOrganizer, event.id, resource);
      expect(other.status).toBe(404);
      expect(other.body.error.code).toBe('NOT_FOUND');

      const missing = await getResource(organizer, 999_999, resource);
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe('NOT_FOUND');

      const badId = await getResource(organizer, 'khong-phai-so', resource);
      expect(badId.status).toBe(404);
      expect(badId.body.error.code).toBe('NOT_FOUND');
    },
  );

  it.each(['stats', 'orders'])('khách bị 401, người mua và quản trị viên bị 403 (%s)', async (resource) => {
    const admin = await createUser('ADMIN');

    const anonymous = await getResource(null, event.id, resource);
    expect(anonymous.status).toBe(401);
    expect(anonymous.body.error.code).toBe('UNAUTHENTICATED');

    const asBuyer = await getResource(buyer, event.id, resource);
    expect(asBuyer.status).toBe(403);
    expect(asBuyer.body.error.code).toBe('FORBIDDEN');

    const asAdmin = await getResource(admin, event.id, resource);
    expect(asAdmin.status).toBe(403);
    expect(asAdmin.body.error.code).toBe('FORBIDDEN');
  });
});

import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';
import { createEvent, createUser } from './helpers/orders.js';

const DAY = 24 * 60 * 60 * 1000;
const app = createApp();

// Ảnh PNG 1x1 hợp lệ để đi qua bước đọc file khi kiểm tra quyền tải ảnh bìa.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

function eventInput(overrides = {}) {
  return {
    title: 'Sự kiện kiểm thử phân quyền',
    description: 'Mô tả sự kiện dùng cho kiểm thử phân quyền.',
    venue: 'Hà Nội',
    startAt: new Date(Date.now() + 7 * DAY).toISOString(),
    endAt: new Date(Date.now() + 7 * DAY + 3 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

let organizer;
let otherOrganizer;
let buyer;
let otherBuyer;
let admin;
let draftEvent;
let pendingEvent;
let approvedEvent;
let ticketType;
let order;
let ticket;

beforeEach(async () => {
  await resetDb();
  organizer = await createUser('ORGANIZER', 1);
  otherOrganizer = await createUser('ORGANIZER', 2);
  buyer = await createUser('BUYER', 1);
  otherBuyer = await createUser('BUYER', 2);
  admin = await createUser('ADMIN', 1);

  draftEvent = await createEvent(organizer.id, {
    title: 'Sự kiện nháp kiểm thử phân quyền',
    status: 'DRAFT',
    ticketTypes: [{ name: 'Thường', price: 150_000, quantityTotal: 100 }],
  });
  [ticketType] = draftEvent.ticketTypes;

  pendingEvent = await createEvent(organizer.id, {
    title: 'Sự kiện chờ duyệt kiểm thử phân quyền',
    status: 'PENDING_REVIEW',
    ticketTypes: [{ name: 'Thường', price: 150_000, quantityTotal: 50 }],
  });

  approvedEvent = await createEvent(organizer.id, {
    title: 'Sự kiện đã duyệt kiểm thử phân quyền',
    status: 'APPROVED',
    ticketTypes: [{ name: 'Thường', price: 150_000, quantityTotal: 50 }],
  });

  order = await prisma.order.create({
    data: {
      code: 'AUTHORDER001',
      userId: buyer.id,
      eventId: draftEvent.id,
      status: 'PAID',
      totalAmount: 150_000,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      paidAt: new Date(),
      items: { create: { ticketTypeId: ticketType.id, quantity: 1, unitPrice: 150_000 } },
    },
  });

  ticket = await prisma.ticket.create({
    data: {
      code: randomBytes(16).toString('hex'),
      orderId: order.id,
      ticketTypeId: ticketType.id,
      eventId: draftEvent.id,
    },
  });
});

afterAll(() => prisma.$disconnect());

function call(user, route) {
  let req = request(app)[route.method](route.path());
  if (user) req = req.set('Cookie', user.cookie);
  if (route.banner) {
    req = req.attach('banner', PNG, { filename: 'anh-bia.png', contentType: 'image/png' });
  } else if (route.body) {
    req = req.send(route.body());
  }
  return req;
}

const organizerRoutes = [
  {
    name: 'GET /api/organizer/events',
    method: 'get',
    path: () => '/api/organizer/events',
    owner: false,
  },
  {
    name: 'POST /api/organizer/events',
    method: 'post',
    path: () => '/api/organizer/events',
    body: () => eventInput(),
    owner: false,
  },
  {
    name: 'GET /api/organizer/events/:id',
    method: 'get',
    path: () => `/api/organizer/events/${draftEvent.id}`,
    owner: true,
  },
  {
    name: 'PATCH /api/organizer/events/:id',
    method: 'patch',
    path: () => `/api/organizer/events/${draftEvent.id}`,
    body: () => ({ title: 'Tên bị đổi trái phép' }),
    owner: true,
  },
  {
    name: 'POST /api/organizer/events/:id/banner',
    method: 'post',
    path: () => `/api/organizer/events/${draftEvent.id}/banner`,
    banner: true,
    owner: true,
  },
  {
    name: 'POST /api/organizer/events/:id/submit',
    method: 'post',
    path: () => `/api/organizer/events/${draftEvent.id}/submit`,
    owner: true,
  },
  {
    name: 'POST /api/organizer/events/:id/ticket-types',
    method: 'post',
    path: () => `/api/organizer/events/${draftEvent.id}/ticket-types`,
    body: () => ({ name: 'VIP', price: 300_000, quantityTotal: 10 }),
    owner: true,
  },
  {
    name: 'PATCH /api/organizer/ticket-types/:id',
    method: 'patch',
    path: () => `/api/organizer/ticket-types/${ticketType.id}`,
    body: () => ({ price: 200_000 }),
    owner: true,
  },
  {
    name: 'DELETE /api/organizer/ticket-types/:id',
    method: 'delete',
    path: () => `/api/organizer/ticket-types/${ticketType.id}`,
    owner: true,
  },
  {
    name: 'GET /api/organizer/events/:id/orders',
    method: 'get',
    path: () => `/api/organizer/events/${draftEvent.id}/orders`,
    owner: true,
  },
  {
    name: 'GET /api/organizer/events/:id/stats',
    method: 'get',
    path: () => `/api/organizer/events/${draftEvent.id}/stats`,
    owner: true,
  },
  {
    name: 'POST /api/organizer/events/:id/check-in',
    method: 'post',
    path: () => `/api/organizer/events/${draftEvent.id}/check-in`,
    body: () => ({ code: ticket.code }),
    owner: true,
  },
];

const adminRoutes = [
  {
    name: 'GET /api/admin/events',
    method: 'get',
    path: () => '/api/admin/events',
  },
  {
    name: 'POST /api/admin/events/:id/approve',
    method: 'post',
    path: () => `/api/admin/events/${pendingEvent.id}/approve`,
  },
  {
    name: 'POST /api/admin/events/:id/reject',
    method: 'post',
    path: () => `/api/admin/events/${pendingEvent.id}/reject`,
    body: () => ({ reason: 'Hồ sơ chưa đầy đủ' }),
  },
];

const buyerRoutes = [
  {
    name: 'POST /api/orders',
    method: 'post',
    path: () => '/api/orders',
    body: () => ({
      eventId: approvedEvent.id,
      items: [{ ticketTypeId: approvedEvent.ticketTypes[0].id, quantity: 1 }],
    }),
    owner: false,
  },
  {
    name: 'GET /api/orders',
    method: 'get',
    path: () => '/api/orders',
    owner: false,
  },
  {
    name: 'GET /api/orders/:id',
    method: 'get',
    path: () => `/api/orders/${order.id}`,
    owner: true,
  },
  {
    name: 'POST /api/orders/:id/cancel',
    method: 'post',
    path: () => `/api/orders/${order.id}/cancel`,
    owner: true,
  },
  {
    name: 'POST /api/orders/:id/pay',
    method: 'post',
    path: () => `/api/orders/${order.id}/pay`,
    owner: true,
  },
  {
    name: 'GET /api/tickets',
    method: 'get',
    path: () => '/api/tickets',
    owner: false,
  },
];

describe('phân quyền route nhà tổ chức', () => {
  it.each(organizerRoutes)('$name: khách chưa đăng nhập nhận 401', async (route) => {
    const res = await call(null, route);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each(organizerRoutes)('$name: người mua nhận 403', async (route) => {
    const res = await call(buyer, route);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each(organizerRoutes)('$name: quản trị viên nhận 403', async (route) => {
    const res = await call(admin, route);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each(organizerRoutes.filter((route) => route.owner))(
    '$name: nhà tổ chức khác bị coi như không có quyền, nhận 404',
    async (route) => {
      const res = await call(otherOrganizer, route);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('nhà tổ chức khác không đổi được dữ liệu của sự kiện này', async () => {
    await call(otherOrganizer, organizerRoutes.find((route) => route.name === 'PATCH /api/organizer/events/:id'));
    await call(otherOrganizer, organizerRoutes.find((route) => route.name === 'POST /api/organizer/events/:id/banner'));
    await call(otherOrganizer, organizerRoutes.find((route) => route.name === 'POST /api/organizer/events/:id/submit'));
    await call(
      otherOrganizer,
      organizerRoutes.find((route) => route.name === 'POST /api/organizer/events/:id/ticket-types'),
    );
    await call(
      otherOrganizer,
      organizerRoutes.find((route) => route.name === 'PATCH /api/organizer/ticket-types/:id'),
    );
    await call(
      otherOrganizer,
      organizerRoutes.find((route) => route.name === 'DELETE /api/organizer/ticket-types/:id'),
    );
    await call(
      otherOrganizer,
      organizerRoutes.find((route) => route.name === 'POST /api/organizer/events/:id/check-in'),
    );

    const savedEvent = await prisma.event.findUnique({
      where: { id: draftEvent.id },
      include: { ticketTypes: true },
    });
    const savedTicket = await prisma.ticket.findUnique({ where: { id: ticket.id } });

    expect(savedEvent).toMatchObject({
      title: 'Sự kiện nháp kiểm thử phân quyền',
      status: 'DRAFT',
      bannerUrl: null,
    });
    expect(savedEvent.ticketTypes).toHaveLength(1);
    expect(savedEvent.ticketTypes[0]).toMatchObject({ id: ticketType.id, price: 150_000 });
    expect(savedTicket.checkedInAt).toBeNull();
  });
});

describe('phân quyền route quản trị viên', () => {
  it.each(adminRoutes)('$name: khách chưa đăng nhập nhận 401', async (route) => {
    const res = await call(null, route);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each(adminRoutes)('$name: người mua nhận 403', async (route) => {
    const res = await call(buyer, route);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each(adminRoutes)('$name: nhà tổ chức nhận 403', async (route) => {
    const res = await call(organizer, route);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('sự kiện chờ duyệt không đổi trạng thái sau các yêu cầu sai vai trò', async () => {
    for (const route of adminRoutes) {
      await call(buyer, route);
      await call(organizer, route);
    }

    const saved = await prisma.event.findUnique({ where: { id: pendingEvent.id } });
    expect(saved.status).toBe('PENDING_REVIEW');
    expect(saved.reviewedById).toBeNull();
  });
});

describe('phân quyền route người mua', () => {
  it.each(buyerRoutes)('$name: khách chưa đăng nhập nhận 401', async (route) => {
    const res = await call(null, route);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each(buyerRoutes)('$name: nhà tổ chức nhận 403', async (route) => {
    const res = await call(organizer, route);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each(buyerRoutes)('$name: quản trị viên nhận 403', async (route) => {
    const res = await call(admin, route);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it.each(buyerRoutes.filter((route) => route.owner))(
    '$name: người mua khác bị coi như không có quyền, nhận 404',
    async (route) => {
      const res = await call(otherBuyer, route);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    },
  );

  it('danh sách đơn và vé chỉ trả dữ liệu của chính người mua', async () => {
    const orders = await call(otherBuyer, buyerRoutes.find((route) => route.name === 'GET /api/orders'));
    const tickets = await call(otherBuyer, buyerRoutes.find((route) => route.name === 'GET /api/tickets'));

    expect(orders.status).toBe(200);
    expect(orders.body.orders).toEqual([]);
    expect(tickets.status).toBe(200);
    expect(tickets.body.tickets).toEqual([]);
  });
});

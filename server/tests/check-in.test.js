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
let event;
let vip;

// Tạo thẳng một vé đã thanh toán trong cơ sở dữ liệu để kiểm thử riêng endpoint check-in.
async function createTicket({ eventId = event.id, ticketTypeId = vip.id, code } = {}) {
  const ticketCode = code ?? randomBytes(16).toString('hex');
  const order = await prisma.order.create({
    data: {
      code: `ORD${randomBytes(8).toString('hex')}`,
      userId: buyer.id,
      eventId,
      status: 'PAID',
      totalAmount: vip.price,
      expiresAt: new Date(),
      paidAt: new Date(),
      tickets: { create: { code: ticketCode, ticketTypeId, eventId } },
    },
    include: { tickets: true },
  });
  return order.tickets[0];
}

function checkIn(user, eventId, body) {
  return request(app)
    .post(`/api/organizer/events/${eventId}/check-in`)
    .set('Cookie', user.cookie)
    .send(body);
}

function savedTicket(id) {
  return prisma.ticket.findUnique({ where: { id } });
}

beforeEach(async () => {
  await resetDb();
  serverErrors.length = 0;
  organizer = await createUser('ORGANIZER');
  otherOrganizer = await createUser('ORGANIZER', 2);
  buyer = await createUser('BUYER');
  event = await createEvent(organizer.id, {
    ticketTypes: [{ name: 'VIP', quantityTotal: 5, price: 500_000 }],
  });
  [vip] = event.ticketTypes;
});
afterAll(() => prisma.$disconnect());

describe('POST /api/organizer/events/:id/check-in', () => {
  it('lần đầu check-in hợp lệ, ghi thời điểm và người check-in', async () => {
    const ticket = await createTicket();

    const res = await checkIn(organizer, event.id, { code: ticket.code });

    expect(res.status).toBe(200);
    expect(res.body.ticket).toEqual({
      id: ticket.id,
      code: ticket.code,
      checkedInAt: expect.any(String),
      ticketType: { id: vip.id, name: 'VIP' },
    });

    const row = await savedTicket(ticket.id);
    expect(row.checkedInAt.toISOString()).toBe(res.body.ticket.checkedInAt);
    expect(row.checkedInById).toBe(organizer.id);
    expect(serverErrors).toEqual([]);
  });

  it('chuẩn hoá khoảng trắng và chữ hoa khi nhập mã tay', async () => {
    const ticket = await createTicket();

    const res = await checkIn(organizer, event.id, { code: `  ${ticket.code.toUpperCase()}  ` });

    expect(res.status).toBe(200);
    expect(res.body.ticket.code).toBe(ticket.code);
    expect(res.body.ticket.checkedInAt).not.toBeNull();
  });

  it('check-in lần hai trả 409 ALREADY_CHECKED_IN kèm thời điểm, không đổi dữ liệu', async () => {
    const ticket = await createTicket();
    const first = await checkIn(organizer, event.id, { code: ticket.code });
    expect(first.status).toBe(200);

    const second = await checkIn(organizer, event.id, { code: ticket.code });

    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({
      code: 'ALREADY_CHECKED_IN',
      message: expect.any(String),
      checkedInAt: first.body.ticket.checkedInAt,
    });
    const row = await savedTicket(ticket.id);
    expect(row.checkedInAt.toISOString()).toBe(first.body.ticket.checkedInAt);
    expect(row.checkedInById).toBe(organizer.id);
    expect(serverErrors).toEqual([]);
  });

  it('vé của sự kiện khác trả 409 TICKET_WRONG_EVENT và không bị check-in', async () => {
    const otherEvent = await createEvent(organizer.id, {
      title: 'Sự kiện khác',
      ticketTypes: [{ name: 'Khác', quantityTotal: 5, price: 100_000 }],
    });
    const [otherType] = otherEvent.ticketTypes;
    const ticket = await createTicket({ eventId: otherEvent.id, ticketTypeId: otherType.id });

    const wrong = await checkIn(organizer, event.id, { code: ticket.code });

    expect(wrong.status).toBe(409);
    expect(wrong.body.error.code).toBe('TICKET_WRONG_EVENT');
    expect((await savedTicket(ticket.id)).checkedInAt).toBeNull();

    const right = await checkIn(organizer, otherEvent.id, { code: ticket.code });
    expect(right.status).toBe(200);
    expect(right.body.ticket.checkedInAt).not.toBeNull();
    expect(serverErrors).toEqual([]);
  });

  it('mã không tồn tại trả 404 TICKET_NOT_FOUND', async () => {
    const missing = randomBytes(16).toString('hex');

    const res = await checkIn(organizer, event.id, { code: missing });

    expect(res.status).toBe(404);
    expect(res.body.error).toMatchObject({
      code: 'TICKET_NOT_FOUND',
      message: expect.stringMatching(/không tìm thấy vé/i),
    });
  });

  it.each([
    ['thiếu mã', {}],
    ['mã rỗng', { code: '' }],
    ['mã toàn khoảng trắng', { code: '   ' }],
    ['mã không phải chuỗi', { code: 123 }],
    ['mã quá dài', { code: 'a'.repeat(101) }],
  ])('%s bị từ chối 422 tại trường code', async (_, body) => {
    const res = await checkIn(organizer, event.id, body);

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'code' }));
  });

  it('nhà tổ chức khác không check-in được sự kiện này và không dò được sự kiện', async () => {
    const ticket = await createTicket();

    const res = await checkIn(otherOrganizer, event.id, { code: ticket.code });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect((await savedTicket(ticket.id)).checkedInAt).toBeNull();

    const ownMissing = await checkIn(organizer, 999_999, { code: ticket.code });
    const badId = await checkIn(organizer, 'khong-phai-so', { code: ticket.code });
    expect([ownMissing.status, badId.status]).toEqual([404, 404]);
  });

  it('khách bị 401, người mua và quản trị viên bị 403', async () => {
    const ticket = await createTicket();
    const admin = await createUser('ADMIN');

    expect((await request(app).post(`/api/organizer/events/${event.id}/check-in`).send({ code: ticket.code })).status).toBe(401);
    expect((await checkIn(buyer, event.id, { code: ticket.code })).status).toBe(403);
    expect((await checkIn(admin, event.id, { code: ticket.code })).status).toBe(403);
    expect((await savedTicket(ticket.id)).checkedInAt).toBeNull();
  });

  it('hai yêu cầu check-in đồng thời chỉ một yêu cầu thành công', async () => {
    const ticket = await createTicket();

    const responses = await Promise.all([
      checkIn(organizer, event.id, { code: ticket.code }),
      checkIn(organizer, event.id, { code: ticket.code }),
    ]);

    const successes = responses.filter((res) => res.status === 200);
    const conflicts = responses.filter((res) => res.status === 409);
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].body.error.code).toBe('ALREADY_CHECKED_IN');
    expect(conflicts[0].body.error.checkedInAt).toBe(successes[0].body.ticket.checkedInAt);

    const row = await savedTicket(ticket.id);
    expect(row.checkedInAt.toISOString()).toBe(successes[0].body.ticket.checkedInAt);
    expect(row.checkedInById).toBe(organizer.id);
    expect(serverErrors).toEqual([]);
  });
});

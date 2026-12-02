import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { accounts, registerAgent } from './helpers/auth.js';
import { prisma, resetDb } from './helpers/db.js';

const DAY = 24 * 60 * 60 * 1000;
const app = createApp();
const adminAccount = { email: 'admin@example.com', password: 'mat-khau-admin' };

async function createEvent(agent, { title = 'Đêm nhạc', withTicketType = true } = {}) {
  const res = await agent.post('/api/organizer/events').send({
    title,
    description: 'Mô tả sự kiện',
    venue: 'Hà Nội',
    startAt: new Date(Date.now() + 7 * DAY).toISOString(),
    endAt: new Date(Date.now() + 8 * DAY).toISOString(),
  });
  expect(res.status).toBe(201);
  if (withTicketType) {
    const added = await agent
      .post(`/api/organizer/events/${res.body.event.id}/ticket-types`)
      .send({ name: 'Thường', price: 150_000, quantityTotal: 100 });
    expect(added.status).toBe(201);
  }
  return res.body.event;
}

async function submit(agent, eventId) {
  const res = await agent.post(`/api/organizer/events/${eventId}/submit`);
  expect(res.status).toBe(200);
  return res.body.event;
}

function saved(eventId) {
  return prisma.event.findUnique({ where: { id: eventId } });
}

let organizer;
let admin;

beforeEach(async () => {
  await resetDb();
  organizer = await registerAgent(app, accounts.organizer);
  const adminUser = await seedAdmin(prisma, adminAccount);
  admin = request.agent(app);
  admin.user = adminUser;
  expect((await admin.post('/api/auth/login').send(adminAccount)).status).toBe(200);
});
afterAll(() => prisma.$disconnect());

describe('POST /api/organizer/events/:id/submit', () => {
  it('chuyển sự kiện nháp có hạng vé sang chờ duyệt', async () => {
    const event = await createEvent(organizer);

    const res = await organizer.post(`/api/organizer/events/${event.id}/submit`);

    expect(res.status).toBe(200);
    expect(res.body.event.status).toBe('PENDING_REVIEW');
    expect((await saved(event.id)).status).toBe('PENDING_REVIEW');
  });

  it('thiếu hạng vé thì không gửi duyệt được', async () => {
    const event = await createEvent(organizer, { withTicketType: false });

    const res = await organizer.post(`/api/organizer/events/${event.id}/submit`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
    expect(res.body.error.message).toMatch(/hạng vé/);
    expect((await saved(event.id)).status).toBe('DRAFT');
  });

  it('sự kiện đã qua thời gian bắt đầu thì không gửi duyệt được', async () => {
    const event = await createEvent(organizer);
    await prisma.event.update({
      where: { id: event.id },
      data: { startAt: new Date(Date.now() - DAY), endAt: new Date(Date.now() + DAY) },
    });

    const res = await organizer.post(`/api/organizer/events/${event.id}/submit`);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/tương lai/);
    expect((await saved(event.id)).status).toBe('DRAFT');
  });

  it('gửi duyệt hai lần thì lần hai bị từ chối', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const res = await organizer.post(`/api/organizer/events/${event.id}/submit`);

    expect(res.status).toBe(409);
  });

  it('sự kiện đã duyệt không gửi duyệt lại được', async () => {
    const event = await createEvent(organizer);
    await prisma.event.update({ where: { id: event.id }, data: { status: 'APPROVED' } });

    expect((await organizer.post(`/api/organizer/events/${event.id}/submit`)).status).toBe(409);
    expect((await saved(event.id)).status).toBe('APPROVED');
  });

  it('sự kiện bị từ chối gửi lại được và lý do cũ được xoá', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);
    await admin.post(`/api/admin/events/${event.id}/reject`).send({ reason: 'Thiếu thông tin' });

    const res = await organizer.post(`/api/organizer/events/${event.id}/submit`);

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ status: 'PENDING_REVIEW', rejectReason: null });
  });

  it('không gửi duyệt được sự kiện của nhà tổ chức khác', async () => {
    const event = await createEvent(organizer);
    const other = await registerAgent(app, accounts.otherOrganizer);

    expect((await other.post(`/api/organizer/events/${event.id}/submit`)).status).toBe(404);
    expect((await saved(event.id)).status).toBe('DRAFT');
  });

  it('khách bị 401, người mua bị 403', async () => {
    const event = await createEvent(organizer);
    const buyer = await registerAgent(app, accounts.buyer);

    expect((await request(app).post(`/api/organizer/events/${event.id}/submit`)).status).toBe(401);
    expect((await buyer.post(`/api/organizer/events/${event.id}/submit`)).status).toBe(403);
  });
});

describe('quyền truy cập /api/admin/events', () => {
  it('chỉ admin vào được', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);
    const buyer = await registerAgent(app, accounts.buyer);

    for (const [agent, status] of [
      [request(app), 401],
      [buyer, 403],
      [organizer, 403],
    ]) {
      expect((await agent.get('/api/admin/events')).status).toBe(status);
      expect((await agent.post(`/api/admin/events/${event.id}/approve`)).status).toBe(status);
      expect((await agent.post(`/api/admin/events/${event.id}/reject`).send({ reason: 'x' })).status).toBe(status);
    }
    expect((await saved(event.id)).status).toBe('PENDING_REVIEW');
  });
});

describe('GET /api/admin/events', () => {
  it('mặc định chỉ liệt kê sự kiện chờ duyệt, gửi trước xếp trước', async () => {
    const first = await createEvent(organizer, { title: 'Gửi trước' });
    const second = await createEvent(organizer, { title: 'Gửi sau' });
    await createEvent(organizer, { title: 'Còn là nháp' });
    await submit(organizer, first.id);
    await submit(organizer, second.id);

    const res = await admin.get('/api/admin/events');

    expect(res.status).toBe(200);
    expect(res.body.events.map((event) => event.title)).toEqual(['Gửi trước', 'Gửi sau']);
  });

  it('trả kèm nhà tổ chức và hạng vé, không lộ mật khẩu', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const res = await admin.get('/api/admin/events');

    expect(res.body.events[0]).toMatchObject({
      id: event.id,
      status: 'PENDING_REVIEW',
      description: 'Mô tả sự kiện',
      organizer: {
        id: organizer.user.id,
        fullName: 'Ban Tổ Chức',
        organizationName: 'Công ty Sự Kiện',
        email: 'btc@example.com',
      },
      ticketTypes: [expect.objectContaining({ name: 'Thường', price: 150_000, quantityTotal: 100 })],
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('lọc theo trạng thái đã duyệt và đã từ chối', async () => {
    const approved = await createEvent(organizer, { title: 'Được duyệt' });
    const rejected = await createEvent(organizer, { title: 'Bị từ chối' });
    await submit(organizer, approved.id);
    await submit(organizer, rejected.id);
    await admin.post(`/api/admin/events/${approved.id}/approve`);
    await admin.post(`/api/admin/events/${rejected.id}/reject`).send({ reason: 'Chưa đạt' });

    const approvedList = await admin.get('/api/admin/events?status=APPROVED');
    const rejectedList = await admin.get('/api/admin/events?status=REJECTED');
    const pendingList = await admin.get('/api/admin/events?status=PENDING_REVIEW');

    expect(approvedList.body.events.map((event) => event.title)).toEqual(['Được duyệt']);
    expect(rejectedList.body.events.map((event) => event.title)).toEqual(['Bị từ chối']);
    expect(pendingList.body.events).toEqual([]);
  });

  it.each(['DRAFT', 'khong-co'])('không cho xem trạng thái %s', async (status) => {
    const res = await admin.get(`/api/admin/events?status=${status}`);
    expect(res.status).toBe(422);
  });
});

describe('POST /api/admin/events/:id/approve', () => {
  it('duyệt sự kiện chờ duyệt và ghi lại người duyệt', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const res = await admin.post(`/api/admin/events/${event.id}/approve`);

    expect(res.status).toBe(200);
    expect(res.body.event.status).toBe('APPROVED');
    const row = await saved(event.id);
    expect(row).toMatchObject({ status: 'APPROVED', reviewedById: admin.user.id, rejectReason: null });
    expect(row.reviewedAt).toBeInstanceOf(Date);
  });

  it('sự kiện chưa gửi duyệt thì không duyệt được', async () => {
    const event = await createEvent(organizer);

    const res = await admin.post(`/api/admin/events/${event.id}/approve`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
    expect((await saved(event.id)).status).toBe('DRAFT');
  });

  it('duyệt hai lần thì lần hai bị từ chối', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);
    await admin.post(`/api/admin/events/${event.id}/approve`);

    expect((await admin.post(`/api/admin/events/${event.id}/approve`)).status).toBe(409);
  });

  it('sự kiện đã qua thời gian bắt đầu thì không duyệt được', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);
    await prisma.event.update({
      where: { id: event.id },
      data: { startAt: new Date(Date.now() - DAY), endAt: new Date(Date.now() + DAY) },
    });

    const res = await admin.post(`/api/admin/events/${event.id}/approve`);

    expect(res.status).toBe(409);
    expect((await saved(event.id)).status).toBe('PENDING_REVIEW');
  });

  it.each(['999999', 'abc'])('sự kiện không tồn tại (%s) trả 404', async (id) => {
    expect((await admin.post(`/api/admin/events/${id}/approve`)).status).toBe(404);
  });
});

describe('POST /api/admin/events/:id/reject', () => {
  it('từ chối kèm lý do, nhà tổ chức đọc được lý do', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const res = await admin.post(`/api/admin/events/${event.id}/reject`).send({ reason: '  Ảnh bìa không phù hợp  ' });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ status: 'REJECTED', rejectReason: 'Ảnh bìa không phù hợp' });
    expect((await saved(event.id)).reviewedById).toBe(admin.user.id);

    const own = await organizer.get(`/api/organizer/events/${event.id}`);
    expect(own.body.event).toMatchObject({ status: 'REJECTED', rejectReason: 'Ảnh bìa không phù hợp' });
  });

  it.each([
    ['không gửi lý do', {}],
    ['lý do toàn khoảng trắng', { reason: '   ' }],
    ['lý do quá dài', { reason: 'a'.repeat(501) }],
  ])('%s thì bị từ chối và sự kiện vẫn chờ duyệt', async (_, body) => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const res = await admin.post(`/api/admin/events/${event.id}/reject`).send(body);

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'reason' }));
    expect((await saved(event.id)).status).toBe('PENDING_REVIEW');
  });

  it('sự kiện đã duyệt thì không từ chối được nữa', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);
    await admin.post(`/api/admin/events/${event.id}/approve`);

    const res = await admin.post(`/api/admin/events/${event.id}/reject`).send({ reason: 'Đổi ý' });

    expect(res.status).toBe(409);
    expect((await saved(event.id)).status).toBe('APPROVED');
  });

  it('duyệt và từ chối cùng lúc thì chỉ một bên thành công', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const results = await Promise.all([
      admin.post(`/api/admin/events/${event.id}/approve`),
      admin.post(`/api/admin/events/${event.id}/reject`).send({ reason: 'Chưa đạt' }),
    ]);

    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
  });
});

describe('sau khi gửi duyệt', () => {
  it('nhà tổ chức không sửa được sự kiện hay hạng vé cho tới khi có kết quả', async () => {
    const event = await createEvent(organizer);
    await submit(organizer, event.id);

    const patch = await organizer.patch(`/api/organizer/events/${event.id}`).send({ title: 'Đổi tên' });
    const add = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send({ name: 'VIP', price: 500_000, quantityTotal: 10 });

    expect([patch.status, add.status]).toEqual([409, 409]);
  });
});

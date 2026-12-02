import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { accounts, registerAgent } from './helpers/auth.js';
import { prisma, resetDb } from './helpers/db.js';

const DAY = 24 * 60 * 60 * 1000;
const app = createApp();

function ticketTypeInput(overrides = {}) {
  return { name: 'Thường', price: 150_000, quantityTotal: 100, ...overrides };
}

async function createEvent(agent) {
  const res = await agent.post('/api/organizer/events').send({
    title: 'Đêm nhạc',
    description: 'Mô tả',
    venue: 'Hà Nội',
    startAt: new Date(Date.now() + 7 * DAY).toISOString(),
    endAt: new Date(Date.now() + 8 * DAY).toISOString(),
  });
  expect(res.status).toBe(201);
  return res.body.event;
}

async function addTicketType(agent, eventId, overrides) {
  const res = await agent
    .post(`/api/organizer/events/${eventId}/ticket-types`)
    .send(ticketTypeInput(overrides));
  expect(res.status).toBe(201);
  return res.body.ticketType;
}

function setStatus(eventId, status) {
  return prisma.event.update({ where: { id: eventId }, data: { status } });
}

function saved(ticketTypeId) {
  return prisma.ticketType.findUnique({ where: { id: ticketTypeId } });
}

let organizer;
let event;

beforeEach(async () => {
  await resetDb();
  organizer = await registerAgent(app, accounts.organizer);
  event = await createEvent(organizer);
});
afterAll(() => prisma.$disconnect());

describe('quyền truy cập hạng vé', () => {
  it('khách bị từ chối 401', async () => {
    const res = await request(app).post(`/api/organizer/events/${event.id}/ticket-types`).send(ticketTypeInput());
    expect(res.status).toBe(401);
    expect((await request(app).patch('/api/organizer/ticket-types/1').send({})).status).toBe(401);
    expect((await request(app).delete('/api/organizer/ticket-types/1')).status).toBe(401);
  });

  it('người mua bị từ chối 403', async () => {
    const buyer = await registerAgent(app, accounts.buyer);
    const res = await buyer.post(`/api/organizer/events/${event.id}/ticket-types`).send(ticketTypeInput());

    expect(res.status).toBe(403);
    expect(await prisma.ticketType.count()).toBe(0);
  });

  it('nhà tổ chức khác không thêm, sửa, xoá được hạng vé của sự kiện này', async () => {
    const ticketType = await addTicketType(organizer, event.id);
    const other = await registerAgent(app, accounts.otherOrganizer);

    const add = await other.post(`/api/organizer/events/${event.id}/ticket-types`).send(ticketTypeInput({ name: 'VIP' }));
    const patch = await other.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ price: 10_000 });
    const remove = await other.delete(`/api/organizer/ticket-types/${ticketType.id}`);

    expect([add.status, patch.status, remove.status]).toEqual([404, 404, 404]);
    expect(await prisma.ticketType.count()).toBe(1);
    expect((await saved(ticketType.id)).price).toBe(150_000);
  });
});

describe('POST /api/organizer/events/:id/ticket-types', () => {
  it('thêm hạng vé, số vé còn lại bằng tổng số vé', async () => {
    const res = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput({ name: '  VIP  ', price: 500_000, quantityTotal: 20 }));

    expect(res.status).toBe(201);
    expect(res.body.ticketType).toEqual({
      id: expect.any(Number),
      eventId: event.id,
      name: 'VIP',
      price: 500_000,
      quantityTotal: 20,
      available: 20,
      saleStartAt: null,
      saleEndAt: null,
    });
  });

  it('hạng vé xuất hiện trong chi tiết sự kiện theo thứ tự tạo', async () => {
    const first = await addTicketType(organizer, event.id, { name: 'Thường' });
    const second = await addTicketType(organizer, event.id, { name: 'VIP' });

    const res = await organizer.get(`/api/organizer/events/${event.id}`);

    expect(res.body.event.ticketTypes.map((type) => type.id)).toEqual([first.id, second.id]);
  });

  it('nhận thời gian mở bán tuỳ chọn', async () => {
    const saleStartAt = new Date(Date.now() + DAY).toISOString();
    const saleEndAt = new Date(Date.now() + 2 * DAY).toISOString();

    const ticketType = await addTicketType(organizer, event.id, { saleStartAt, saleEndAt });

    expect(ticketType).toMatchObject({ saleStartAt, saleEndAt });
  });

  it('bỏ qua số vé còn lại và mã sự kiện do trình duyệt gửi lên', async () => {
    const res = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput({ quantityTotal: 10, available: 9999, eventId: 9999 }));

    expect(res.status).toBe(201);
    expect(res.body.ticketType).toMatchObject({ eventId: event.id, available: 10 });
  });

  it.each([
    ['thiếu tên', { name: ' ' }, 'name'],
    ['giá dưới 10.000đ', { price: 9_999 }, 'price'],
    ['giá không phải số nguyên', { price: 10_000.5 }, 'price'],
    ['giá là chuỗi', { price: '150000' }, 'price'],
    ['số lượng bằng 0', { quantityTotal: 0 }, 'quantityTotal'],
    ['số lượng âm', { quantityTotal: -5 }, 'quantityTotal'],
    ['số lượng quá lớn', { quantityTotal: 1_000_000 }, 'quantityTotal'],
    ['thời gian mở bán sai định dạng', { saleStartAt: 'hôm nay' }, 'saleStartAt'],
  ])('%s bị từ chối', async (_, override, field) => {
    const res = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput(override));

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field }));
    expect(await prisma.ticketType.count()).toBe(0);
  });

  it('đóng bán không sau mở bán bị từ chối', async () => {
    const at = new Date(Date.now() + DAY).toISOString();
    const res = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput({ saleStartAt: at, saleEndAt: at }));

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'saleEndAt' }));
  });

  it('trùng tên trong cùng sự kiện bị từ chối, không phân biệt hoa thường', async () => {
    await addTicketType(organizer, event.id, { name: 'VIP' });

    const res = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput({ name: 'vip' }));

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'name' }));
  });

  it('ký tự _ và % trong tên không bị hiểu là ký tự đại diện khi so trùng', async () => {
    await addTicketType(organizer, event.id, { name: 'VIP' });

    await addTicketType(organizer, event.id, { name: 'V_P' });
    await addTicketType(organizer, event.id, { name: '%' });

    const sameAgain = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput({ name: 'v_p' }));
    expect(sameAgain.status).toBe(422);
  });

  it('cùng tên ở sự kiện khác thì được', async () => {
    await addTicketType(organizer, event.id, { name: 'VIP' });
    const otherEvent = await createEvent(organizer);

    await addTicketType(organizer, otherEvent.id, { name: 'VIP' });
  });

  it('mỗi sự kiện tối đa 20 hạng vé', async () => {
    await prisma.ticketType.createMany({
      data: Array.from({ length: 20 }, (_, i) => ({
        eventId: event.id,
        name: `Hạng ${i + 1}`,
        price: 100_000,
        quantityTotal: 10,
        available: 10,
      })),
    });

    const res = await organizer
      .post(`/api/organizer/events/${event.id}/ticket-types`)
      .send(ticketTypeInput({ name: 'Hạng 21' }));

    expect(res.status).toBe(422);
    expect(await prisma.ticketType.count()).toBe(20);
  });

  it('sự kiện không tồn tại trả 404', async () => {
    const res = await organizer.post('/api/organizer/events/999999/ticket-types').send(ticketTypeInput());
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/organizer/ticket-types/:id', () => {
  it('sửa hạng vé của sự kiện nháp; số vé còn lại đi theo tổng số vé', async () => {
    const ticketType = await addTicketType(organizer, event.id, { quantityTotal: 100 });

    const res = await organizer
      .patch(`/api/organizer/ticket-types/${ticketType.id}`)
      .send({ name: 'Phổ thông', price: 200_000, quantityTotal: 40 });

    expect(res.status).toBe(200);
    expect(res.body.ticketType).toMatchObject({ name: 'Phổ thông', price: 200_000, quantityTotal: 40, available: 40 });
  });

  it('sửa một trường thì các trường khác giữ nguyên', async () => {
    const ticketType = await addTicketType(organizer, event.id);

    const res = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ price: 180_000 });

    expect(res.body.ticketType).toMatchObject({ name: 'Thường', price: 180_000, quantityTotal: 100, available: 100 });
  });

  it('xoá thời gian mở bán bằng null', async () => {
    const ticketType = await addTicketType(organizer, event.id, {
      saleStartAt: new Date(Date.now() + DAY).toISOString(),
      saleEndAt: new Date(Date.now() + 2 * DAY).toISOString(),
    });

    const res = await organizer
      .patch(`/api/organizer/ticket-types/${ticketType.id}`)
      .send({ saleStartAt: null, saleEndAt: null });

    expect(res.body.ticketType).toMatchObject({ saleStartAt: null, saleEndAt: null });
  });

  it('đóng bán mới không sau thời điểm mở bán đang lưu bị từ chối', async () => {
    const saleStartAt = new Date(Date.now() + 2 * DAY).toISOString();
    const ticketType = await addTicketType(organizer, event.id, { saleStartAt });

    const res = await organizer
      .patch(`/api/organizer/ticket-types/${ticketType.id}`)
      .send({ saleEndAt: new Date(Date.now() + DAY).toISOString() });

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'saleEndAt' }));
  });

  it('đổi tên trùng hạng vé khác bị từ chối, giữ nguyên tên mình thì được', async () => {
    await addTicketType(organizer, event.id, { name: 'VIP' });
    const ticketType = await addTicketType(organizer, event.id, { name: 'Thường' });

    const clash = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ name: 'VIP' });
    const same = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ name: 'Thường' });

    expect(clash.status).toBe(422);
    expect(same.status).toBe(200);
  });

  it('không cho đặt thẳng số vé còn lại', async () => {
    const ticketType = await addTicketType(organizer, event.id, { quantityTotal: 10 });

    const res = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ available: 0 });

    expect(res.status).toBe(200);
    expect((await saved(ticketType.id)).available).toBe(10);
  });

  it.each(['999999', 'abc'])('hạng vé không tồn tại (%s) trả 404', async (id) => {
    expect((await organizer.patch(`/api/organizer/ticket-types/${id}`).send({ price: 20_000 })).status).toBe(404);
  });
});

describe('DELETE /api/organizer/ticket-types/:id', () => {
  it('xoá hạng vé của sự kiện nháp', async () => {
    const ticketType = await addTicketType(organizer, event.id);

    const res = await organizer.delete(`/api/organizer/ticket-types/${ticketType.id}`);

    expect(res.status).toBe(204);
    expect(await saved(ticketType.id)).toBeNull();
  });

  it('hạng vé không tồn tại trả 404', async () => {
    expect((await organizer.delete('/api/organizer/ticket-types/999999')).status).toBe(404);
  });
});

describe('sự kiện đang chờ duyệt', () => {
  it('không thêm, sửa, xoá được hạng vé', async () => {
    const ticketType = await addTicketType(organizer, event.id);
    await setStatus(event.id, 'PENDING_REVIEW');

    const add = await organizer.post(`/api/organizer/events/${event.id}/ticket-types`).send(ticketTypeInput({ name: 'VIP' }));
    const patch = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ quantityTotal: 200 });
    const remove = await organizer.delete(`/api/organizer/ticket-types/${ticketType.id}`);

    expect([add.status, patch.status, remove.status]).toEqual([409, 409, 409]);
    expect(add.body.error.code).toBe('INVALID_STATE');
    expect(await saved(ticketType.id)).toMatchObject({ quantityTotal: 100, available: 100 });
  });
});

describe('sự kiện đã duyệt', () => {
  let ticketType;

  beforeEach(async () => {
    ticketType = await addTicketType(organizer, event.id, { quantityTotal: 10 });
    await setStatus(event.id, 'APPROVED');
  });

  it('không thêm được hạng vé mới', async () => {
    const res = await organizer.post(`/api/organizer/events/${event.id}/ticket-types`).send(ticketTypeInput({ name: 'VIP' }));
    expect(res.status).toBe(409);
  });

  it('không xoá được hạng vé', async () => {
    expect((await organizer.delete(`/api/organizer/ticket-types/${ticketType.id}`)).status).toBe(409);
    expect(await saved(ticketType.id)).not.toBeNull();
  });

  it.each([
    ['giá', { price: 10_000 }],
    ['tên', { name: 'Tên khác' }],
    ['thời gian mở bán', { saleStartAt: new Date(Date.now() + DAY).toISOString() }],
  ])('không đổi được %s', async (_, changes) => {
    const res = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send(changes);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
    expect(await saved(ticketType.id)).toMatchObject({ name: 'Thường', price: 150_000, saleStartAt: null });
  });

  it('không giảm được số lượng', async () => {
    const res = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ quantityTotal: 9 });

    expect(res.status).toBe(409);
    expect(await saved(ticketType.id)).toMatchObject({ quantityTotal: 10, available: 10 });
  });

  it('tăng số lượng thì số vé còn lại tăng đúng phần chênh, vé đã bán giữ nguyên', async () => {
    // 7 vé đã bán hoặc đang được giữ.
    await prisma.ticketType.update({ where: { id: ticketType.id }, data: { available: 3 } });

    const res = await organizer.patch(`/api/organizer/ticket-types/${ticketType.id}`).send({ quantityTotal: 15 });

    expect(res.status).toBe(200);
    expect(res.body.ticketType).toMatchObject({ quantityTotal: 15, available: 8 });
  });

  it('gửi lại đúng giá trị đang lưu của trường bị khoá thì không bị từ chối', async () => {
    const res = await organizer
      .patch(`/api/organizer/ticket-types/${ticketType.id}`)
      .send({ name: 'Thường', price: 150_000, quantityTotal: 12, saleStartAt: null, saleEndAt: null });

    expect(res.status).toBe(200);
    expect(res.body.ticketType).toMatchObject({ quantityTotal: 12, available: 12 });
  });
});

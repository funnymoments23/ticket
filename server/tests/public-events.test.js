import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { prisma, resetDb } from './helpers/db.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const app = createApp();

let organizer;

async function createEvent({ ticketTypes = [{}], ...overrides } = {}) {
  return prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Đêm nhạc mùa đông',
      description: 'Một đêm nhạc acoustic.',
      venue: 'Nhà hát Lớn, Hà Nội',
      startAt: new Date(Date.now() + 7 * DAY),
      endAt: new Date(Date.now() + 7 * DAY + 3 * HOUR),
      status: 'APPROVED',
      ...overrides,
      ticketTypes: {
        create: ticketTypes.map((type) => ({
          name: 'Thường',
          price: 150_000,
          quantityTotal: 100,
          available: 100,
          ...type,
        })),
      },
    },
  });
}

function titles(res) {
  return res.body.events.map((event) => event.title);
}

beforeEach(async () => {
  await resetDb();
  organizer = await prisma.user.create({
    data: {
      email: 'btc@example.com',
      passwordHash: 'x',
      fullName: 'Ban Tổ Chức',
      role: 'ORGANIZER',
      organizationName: 'Công ty Sự Kiện',
    },
  });
});
afterAll(() => prisma.$disconnect());

describe('GET /api/events', () => {
  it('không cần đăng nhập và chỉ trả sự kiện đã duyệt', async () => {
    await createEvent({ title: 'Đã duyệt' });
    await createEvent({ title: 'Bản nháp', status: 'DRAFT' });
    await createEvent({ title: 'Chờ duyệt', status: 'PENDING_REVIEW' });
    await createEvent({ title: 'Bị từ chối', status: 'REJECTED' });

    const res = await request(app).get('/api/events');

    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Đã duyệt']);
    expect(res.body.total).toBe(1);
  });

  it('ẩn sự kiện đã kết thúc, vẫn hiện sự kiện đang diễn ra', async () => {
    await createEvent({ title: 'Đã kết thúc', startAt: new Date(Date.now() - 2 * DAY), endAt: new Date(Date.now() - DAY) });
    await createEvent({ title: 'Đang diễn ra', startAt: new Date(Date.now() - HOUR), endAt: new Date(Date.now() + HOUR) });

    const res = await request(app).get('/api/events');

    expect(titles(res)).toEqual(['Đang diễn ra']);
  });

  it('xếp theo thời gian bắt đầu, sớm nhất trước', async () => {
    await createEvent({ title: 'Sau', startAt: new Date(Date.now() + 9 * DAY), endAt: new Date(Date.now() + 10 * DAY) });
    await createEvent({ title: 'Trước', startAt: new Date(Date.now() + 2 * DAY), endAt: new Date(Date.now() + 3 * DAY) });

    expect(titles(await request(app).get('/api/events'))).toEqual(['Trước', 'Sau']);
  });

  it('mỗi sự kiện có giá thấp nhất và tên nhà tổ chức, không lộ thông tin riêng', async () => {
    const event = await createEvent({
      ticketTypes: [
        { name: 'VIP', price: 500_000 },
        { name: 'Thường', price: 150_000 },
      ],
      rejectReason: 'ghi chú nội bộ cũ',
    });

    const res = await request(app).get('/api/events');

    expect(res.body.events[0]).toEqual({
      id: event.id,
      title: 'Đêm nhạc mùa đông',
      venue: 'Nhà hát Lớn, Hà Nội',
      bannerUrl: null,
      startAt: event.startAt.toISOString(),
      endAt: event.endAt.toISOString(),
      organizerName: 'Công ty Sự Kiện',
      minPrice: 150_000,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/btc@example\.com|ghi chú nội bộ|password/i);
  });

  it('tìm theo tên hoặc địa điểm, không phân biệt hoa thường', async () => {
    await createEvent({ title: 'Đêm nhạc Jazz', venue: 'Hà Nội' });
    await createEvent({ title: 'Hội thảo công nghệ', venue: 'Đà Nẵng' });

    expect(titles(await request(app).get('/api/events').query({ q: 'JAZZ' }))).toEqual(['Đêm nhạc Jazz']);
    expect(titles(await request(app).get('/api/events').query({ q: 'đà nẵng' }))).toEqual(['Hội thảo công nghệ']);
    expect(titles(await request(app).get('/api/events').query({ q: 'không có gì' }))).toEqual([]);
  });

  it('ký tự % và _ trong từ khoá được hiểu là chữ thường, không phải ký tự đại diện', async () => {
    await createEvent({ title: 'Giảm 50% vé' });
    await createEvent({ title: 'Sự kiện khác' });

    expect(titles(await request(app).get('/api/events').query({ q: '%' }))).toEqual(['Giảm 50% vé']);
    expect(titles(await request(app).get('/api/events').query({ q: '_' }))).toEqual([]);
  });

  it('lọc theo khoảng thời gian bắt đầu', async () => {
    await createEvent({ title: 'Tuần này', startAt: new Date(Date.now() + 2 * DAY), endAt: new Date(Date.now() + 3 * DAY) });
    await createEvent({ title: 'Tháng sau', startAt: new Date(Date.now() + 30 * DAY), endAt: new Date(Date.now() + 31 * DAY) });

    const res = await request(app)
      .get('/api/events')
      .query({ from: new Date(Date.now() + 20 * DAY).toISOString(), to: new Date(Date.now() + 40 * DAY).toISOString() });
    const onlyTo = await request(app)
      .get('/api/events')
      .query({ to: new Date(Date.now() + 5 * DAY).toISOString() });

    expect(titles(res)).toEqual(['Tháng sau']);
    expect(titles(onlyTo)).toEqual(['Tuần này']);
  });

  it('phân trang và trả tổng số sự kiện', async () => {
    for (let i = 1; i <= 5; i += 1) {
      await createEvent({ title: `Sự kiện ${i}`, startAt: new Date(Date.now() + i * DAY), endAt: new Date(Date.now() + i * DAY + HOUR) });
    }

    const first = await request(app).get('/api/events').query({ page: 1, pageSize: 2 });
    const third = await request(app).get('/api/events').query({ page: 3, pageSize: 2 });
    const beyond = await request(app).get('/api/events').query({ page: 9, pageSize: 2 });

    expect(titles(first)).toEqual(['Sự kiện 1', 'Sự kiện 2']);
    expect(first.body).toMatchObject({ total: 5, page: 1, pageSize: 2 });
    expect(titles(third)).toEqual(['Sự kiện 5']);
    expect(beyond.body).toMatchObject({ events: [], total: 5 });
  });

  it.each([
    ['trang 0', { page: 0 }],
    ['trang không phải số', { page: 'abc' }],
    ['cỡ trang quá lớn', { pageSize: 51 }],
    ['ngày sai định dạng', { from: 'hôm qua' }],
    ['từ khoá quá dài', { q: 'a'.repeat(101) }],
  ])('tham số sai (%s) trả 422', async (_, query) => {
    expect((await request(app).get('/api/events').query(query)).status).toBe(422);
  });
});

describe('GET /api/events/:id', () => {
  it('trả chi tiết sự kiện đã duyệt kèm hạng vé và tình trạng bán', async () => {
    const event = await createEvent({
      ticketTypes: [
        { name: 'Thường', price: 150_000, quantityTotal: 100, available: 40 },
        { name: 'VIP', price: 500_000, quantityTotal: 10, available: 0 },
        { name: 'Sắp mở', saleStartAt: new Date(Date.now() + DAY) },
      ],
    });

    const res = await request(app).get(`/api/events/${event.id}`);

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: event.id,
      title: 'Đêm nhạc mùa đông',
      description: 'Một đêm nhạc acoustic.',
      venue: 'Nhà hát Lớn, Hà Nội',
      organizerName: 'Công ty Sự Kiện',
    });
    expect(res.body.event.ticketTypes).toEqual([
      expect.objectContaining({ name: 'Thường', price: 150_000, available: 40, saleState: 'ON_SALE' }),
      expect.objectContaining({ name: 'VIP', available: 0, saleState: 'SOLD_OUT' }),
      expect.objectContaining({ name: 'Sắp mở', saleState: 'NOT_STARTED' }),
    ]);
    expect(res.body.event.ticketTypes[0].saleClosesAt).toBe(event.startAt.toISOString());
  });

  it('không lộ email nhà tổ chức, trạng thái duyệt hay tổng số vé phát hành', async () => {
    const event = await createEvent();

    const res = await request(app).get(`/api/events/${event.id}`);

    expect(Object.keys(res.body.event).sort()).toEqual(
      ['bannerUrl', 'description', 'endAt', 'id', 'organizerName', 'startAt', 'ticketTypes', 'title', 'venue'].sort(),
    );
    expect(Object.keys(res.body.event.ticketTypes[0]).sort()).toEqual(
      ['available', 'id', 'name', 'price', 'saleClosesAt', 'saleOpensAt', 'saleState'].sort(),
    );
  });

  it('nhà tổ chức không có tên tổ chức thì dùng họ tên', async () => {
    await prisma.user.update({ where: { id: organizer.id }, data: { organizationName: null } });
    const event = await createEvent();

    const res = await request(app).get(`/api/events/${event.id}`);

    expect(res.body.event.organizerName).toBe('Ban Tổ Chức');
  });

  it('sự kiện đã kết thúc vẫn xem được, vé ở trạng thái đã đóng bán', async () => {
    const event = await createEvent({ startAt: new Date(Date.now() - 2 * DAY), endAt: new Date(Date.now() - DAY) });

    const res = await request(app).get(`/api/events/${event.id}`);

    expect(res.status).toBe(200);
    expect(res.body.event.ticketTypes[0].saleState).toBe('ENDED');
  });

  it.each(['DRAFT', 'PENDING_REVIEW', 'REJECTED'])('sự kiện %s trả 404', async (status) => {
    const event = await createEvent({ status });

    expect((await request(app).get(`/api/events/${event.id}`)).status).toBe(404);
  });

  it.each(['999999', 'abc', '0'])('mã không tồn tại hoặc sai dạng (%s) trả 404', async (id) => {
    expect((await request(app).get(`/api/events/${id}`)).status).toBe(404);
  });
});

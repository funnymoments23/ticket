import { existsSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { accounts, registerAgent } from './helpers/auth.js';
import { prisma, resetDb } from './helpers/db.js';

const DAY = 24 * 60 * 60 * 1000;
const app = createApp();

function eventInput(overrides = {}) {
  return {
    title: 'Đêm nhạc mùa đông',
    description: 'Một đêm nhạc acoustic.',
    venue: 'Nhà hát Lớn, Hà Nội',
    startAt: new Date(Date.now() + 7 * DAY).toISOString(),
    endAt: new Date(Date.now() + 7 * DAY + 3 * 60 * 60 * 1000).toISOString(),
    ...overrides,
  };
}

async function createEvent(agent, overrides) {
  const res = await agent.post('/api/organizer/events').send(eventInput(overrides));
  expect(res.status).toBe(201);
  return res.body.event;
}

function setStatus(id, status) {
  return prisma.event.update({ where: { id }, data: { status } });
}

// Ảnh PNG 1x1 hợp lệ.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);

function bannerFile(bannerUrl) {
  return path.join(config.uploadDir, bannerUrl.replace('/uploads/', ''));
}

let organizer;

beforeEach(async () => {
  await resetDb();
  organizer = await registerAgent(app, accounts.organizer);
});
afterAll(() => prisma.$disconnect());

describe('quyền truy cập /api/organizer/events', () => {
  it('khách bị từ chối 401', async () => {
    expect((await request(app).get('/api/organizer/events')).status).toBe(401);
    expect((await request(app).post('/api/organizer/events').send(eventInput())).status).toBe(401);
  });

  it('người mua bị từ chối 403', async () => {
    const buyer = await registerAgent(app, accounts.buyer);

    expect((await buyer.get('/api/organizer/events')).status).toBe(403);
    expect((await buyer.post('/api/organizer/events').send(eventInput())).status).toBe(403);
    expect(await prisma.event.count()).toBe(0);
  });
});

describe('POST /api/organizer/events', () => {
  it('tạo sự kiện nháp thuộc về nhà tổ chức đang đăng nhập', async () => {
    const res = await organizer.post('/api/organizer/events').send(eventInput({ title: '  Đêm nhạc  ' }));

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      id: expect.any(Number),
      title: 'Đêm nhạc',
      venue: 'Nhà hát Lớn, Hà Nội',
      status: 'DRAFT',
      bannerUrl: null,
      rejectReason: null,
    });

    const saved = await prisma.event.findUnique({ where: { id: res.body.event.id } });
    expect(saved.organizerId).toBe(organizer.user.id);
  });

  it('bỏ qua trạng thái và chủ sở hữu do trình duyệt gửi lên', async () => {
    const res = await organizer
      .post('/api/organizer/events')
      .send(eventInput({ status: 'APPROVED', organizerId: 9999, bannerUrl: 'https://ke-xau.example/a.png' }));

    expect(res.status).toBe(201);
    expect(res.body.event.status).toBe('DRAFT');
    expect(res.body.event.bannerUrl).toBeNull();
    const saved = await prisma.event.findUnique({ where: { id: res.body.event.id } });
    expect(saved.organizerId).toBe(organizer.user.id);
  });

  it.each([
    ['thiếu tên', { title: '  ' }, 'title'],
    ['thiếu mô tả', { description: undefined }, 'description'],
    ['thiếu địa điểm', { venue: '' }, 'venue'],
    ['thời gian bắt đầu sai định dạng', { startAt: 'ngày mai' }, 'startAt'],
    ['bắt đầu trong quá khứ', { startAt: new Date(Date.now() - DAY).toISOString() }, 'startAt'],
  ])('%s bị từ chối', async (_, override, field) => {
    const res = await organizer.post('/api/organizer/events').send(eventInput(override));

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field }));
    expect(await prisma.event.count()).toBe(0);
  });

  it('kết thúc không sau bắt đầu bị từ chối', async () => {
    const startAt = new Date(Date.now() + 7 * DAY).toISOString();
    const res = await organizer.post('/api/organizer/events').send(eventInput({ startAt, endAt: startAt }));

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'endAt' }));
  });
});

describe('GET /api/organizer/events', () => {
  it('chỉ trả sự kiện của mình, mới nhất trước', async () => {
    const first = await createEvent(organizer, { title: 'Sự kiện 1' });
    const second = await createEvent(organizer, { title: 'Sự kiện 2' });
    const other = await registerAgent(app, accounts.otherOrganizer);
    await createEvent(other, { title: 'Của người khác' });

    const res = await organizer.get('/api/organizer/events');

    expect(res.status).toBe(200);
    expect(res.body.events.map((event) => event.id)).toEqual([second.id, first.id]);
  });
});

describe('GET /api/organizer/events/:id', () => {
  it('trả sự kiện của mình', async () => {
    const event = await createEvent(organizer);
    const res = await organizer.get(`/api/organizer/events/${event.id}`);

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ id: event.id, title: event.title });
  });

  it('sự kiện của nhà tổ chức khác trả 404', async () => {
    const event = await createEvent(organizer);
    const other = await registerAgent(app, accounts.otherOrganizer);

    expect((await other.get(`/api/organizer/events/${event.id}`)).status).toBe(404);
  });

  it.each(['999999', 'abc', '1.5', '-1'])('mã sự kiện không tồn tại hoặc sai dạng (%s) trả 404', async (id) => {
    expect((await organizer.get(`/api/organizer/events/${id}`)).status).toBe(404);
  });
});

describe('PATCH /api/organizer/events/:id', () => {
  it('sửa một phần sự kiện nháp, các trường khác giữ nguyên', async () => {
    const event = await createEvent(organizer);
    const res = await organizer.patch(`/api/organizer/events/${event.id}`).send({ title: 'Tên mới' });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ title: 'Tên mới', venue: event.venue, startAt: event.startAt });
  });

  it('không cho đổi trạng thái qua PATCH', async () => {
    const event = await createEvent(organizer);
    const res = await organizer.patch(`/api/organizer/events/${event.id}`).send({ status: 'APPROVED' });

    expect(res.status).toBe(200);
    expect(res.body.event.status).toBe('DRAFT');
  });

  it('từ chối khi kết thúc mới không sau thời gian bắt đầu đang lưu', async () => {
    const event = await createEvent(organizer);
    const res = await organizer.patch(`/api/organizer/events/${event.id}`).send({ endAt: event.startAt });

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'endAt' }));
  });

  it('không sửa được sự kiện của nhà tổ chức khác', async () => {
    const event = await createEvent(organizer);
    const other = await registerAgent(app, accounts.otherOrganizer);

    const res = await other.patch(`/api/organizer/events/${event.id}`).send({ title: 'Chiếm quyền' });

    expect(res.status).toBe(404);
    expect((await prisma.event.findUnique({ where: { id: event.id } })).title).toBe(event.title);
  });

  it('sự kiện đang chờ duyệt không sửa được', async () => {
    const event = await createEvent(organizer);
    await setStatus(event.id, 'PENDING_REVIEW');

    const res = await organizer.patch(`/api/organizer/events/${event.id}`).send({ description: 'Mới' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE');
  });

  it('sự kiện bị từ chối sửa lại được', async () => {
    const event = await createEvent(organizer);
    await setStatus(event.id, 'REJECTED');

    const res = await organizer.patch(`/api/organizer/events/${event.id}`).send({ title: 'Đã sửa theo góp ý' });

    expect(res.status).toBe(200);
  });

  it('sự kiện đã duyệt chỉ sửa được mô tả', async () => {
    const event = await createEvent(organizer);
    await setStatus(event.id, 'APPROVED');

    const description = await organizer
      .patch(`/api/organizer/events/${event.id}`)
      .send({ description: 'Mô tả mới' });
    const title = await organizer
      .patch(`/api/organizer/events/${event.id}`)
      .send({ description: 'Lần hai', title: 'Tên mới' });

    expect(description.status).toBe(200);
    expect(description.body.event.description).toBe('Mô tả mới');
    expect(title.status).toBe(409);
    expect(title.body.error.code).toBe('INVALID_STATE');
    const saved = await prisma.event.findUnique({ where: { id: event.id } });
    expect(saved).toMatchObject({ title: event.title, description: 'Mô tả mới' });
  });
});

describe('POST /api/organizer/events/:id/banner', () => {
  it('lưu ảnh, trả đường dẫn và ảnh tải lại được', async () => {
    const event = await createEvent(organizer);

    const res = await organizer
      .post(`/api/organizer/events/${event.id}/banner`)
      .attach('banner', PNG, { filename: 'anh bia.png', contentType: 'image/png' });

    expect(res.status).toBe(200);
    expect(res.body.event.bannerUrl).toMatch(/^\/uploads\/banners\/[a-f0-9]{32}\.png$/);
    expect(existsSync(bannerFile(res.body.event.bannerUrl))).toBe(true);

    const image = await request(app).get(res.body.event.bannerUrl);
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
  });

  it('đặt đuôi file theo nội dung thật, không theo tên file gửi lên', async () => {
    const event = await createEvent(organizer);

    const res = await organizer
      .post(`/api/organizer/events/${event.id}/banner`)
      .attach('banner', JPEG, { filename: '../../x.html', contentType: 'text/html' });

    expect(res.status).toBe(200);
    expect(res.body.event.bannerUrl).toMatch(/^\/uploads\/banners\/[a-f0-9]{32}\.jpg$/);
  });

  it('thay ảnh mới thì xoá file ảnh cũ', async () => {
    const event = await createEvent(organizer);
    const url = `/api/organizer/events/${event.id}/banner`;

    const first = await organizer.post(url).attach('banner', PNG, 'a.png');
    const second = await organizer.post(url).attach('banner', PNG, 'b.png');

    expect(second.body.event.bannerUrl).not.toBe(first.body.event.bannerUrl);
    expect(existsSync(bannerFile(first.body.event.bannerUrl))).toBe(false);
    expect(existsSync(bannerFile(second.body.event.bannerUrl))).toBe(true);
  });

  it('file không phải ảnh bị từ chối dù khai là ảnh', async () => {
    const event = await createEvent(organizer);

    const res = await organizer
      .post(`/api/organizer/events/${event.id}/banner`)
      .attach('banner', Buffer.from('<script>alert(1)</script>'), {
        filename: 'anh.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect((await prisma.event.findUnique({ where: { id: event.id } })).bannerUrl).toBeNull();
  });

  it('ảnh quá 2MB bị từ chối', async () => {
    const event = await createEvent(organizer);
    const tooBig = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);

    const res = await organizer.post(`/api/organizer/events/${event.id}/banner`).attach('banner', tooBig, 'to.png');

    expect(res.status).toBe(422);
    expect(res.body.error.message).toMatch(/2MB/);
  });

  it('không gửi file bị từ chối', async () => {
    const event = await createEvent(organizer);

    const res = await organizer.post(`/api/organizer/events/${event.id}/banner`);

    expect(res.status).toBe(422);
  });

  it('không tải ảnh lên được cho sự kiện của nhà tổ chức khác', async () => {
    const event = await createEvent(organizer);
    const other = await registerAgent(app, accounts.otherOrganizer);

    const res = await other.post(`/api/organizer/events/${event.id}/banner`).attach('banner', PNG, 'a.png');

    expect(res.status).toBe(404);
    expect((await prisma.event.findUnique({ where: { id: event.id } })).bannerUrl).toBeNull();
  });

  it('sự kiện đang chờ duyệt không đổi được ảnh', async () => {
    const event = await createEvent(organizer);
    await setStatus(event.id, 'PENDING_REVIEW');

    const res = await organizer.post(`/api/organizer/events/${event.id}/banner`).attach('banner', PNG, 'a.png');

    expect(res.status).toBe(409);
  });
});

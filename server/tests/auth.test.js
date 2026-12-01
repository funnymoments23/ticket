import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../prisma/seed.js';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { requireAuth, requireRole } from '../src/middleware/auth.js';
import { prisma, resetDb } from './helpers/db.js';

const buyer = { email: 'mua@example.com', password: 'mat-khau-123', fullName: 'Người Mua', role: 'BUYER' };
const organizer = {
  email: 'btc@example.com',
  password: 'mat-khau-123',
  fullName: 'Ban Tổ Chức',
  role: 'ORGANIZER',
  organizationName: 'Công ty Sự Kiện',
};

const app = createApp({
  configure(router) {
    router.get('/chi-admin', requireAuth, requireRole('ADMIN'), (req, res) => res.json({ ok: true }));
    router.get('/btc-hoac-admin', requireAuth, requireRole('ORGANIZER', 'ADMIN'), (req, res) =>
      res.json({ ok: true }),
    );
  },
});

function tokenCookie(res) {
  return (res.headers['set-cookie'] ?? []).find((cookie) => cookie.startsWith('token='));
}

async function registerAgent(data) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(data);
  expect(res.status).toBe(201);
  return agent;
}

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('POST /api/auth/register', () => {
  it('tạo người mua, trả thông tin không kèm mật khẩu và đặt cookie httpOnly', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...buyer, email: '  Mua@Example.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({
      id: expect.any(Number),
      email: 'mua@example.com',
      fullName: 'Người Mua',
      role: 'BUYER',
      organizationName: null,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
    expect(tokenCookie(res)).toMatch(/HttpOnly/i);
    expect(tokenCookie(res)).toMatch(/SameSite=Lax/i);
  });

  it('lưu mật khẩu ở dạng băm', async () => {
    await request(app).post('/api/auth/register').send(buyer);

    const user = await prisma.user.findUnique({ where: { email: buyer.email } });
    expect(user.passwordHash).not.toBe(buyer.password);
    expect(user.passwordHash).toMatch(/^\$2/);
  });

  it('tạo nhà tổ chức kèm tên tổ chức', async () => {
    const res = await request(app).post('/api/auth/register').send(organizer);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ role: 'ORGANIZER', organizationName: 'Công ty Sự Kiện' });
  });

  it('nhà tổ chức thiếu tên tổ chức bị từ chối', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...organizer, organizationName: undefined });

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toContainEqual(
      expect.objectContaining({ field: 'organizationName' }),
    );
  });

  it('không tự đăng ký được admin', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...buyer, role: 'ADMIN' });

    expect(res.status).toBe(422);
    expect(await prisma.user.count()).toBe(0);
  });

  it('email đã dùng bị từ chối, không phân biệt hoa thường', async () => {
    await request(app).post('/api/auth/register').send(buyer);
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...buyer, email: 'MUA@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it.each([
    ['email sai định dạng', { email: 'khong-phai-email' }, 'email'],
    ['mật khẩu dưới 8 ký tự', { password: '1234567' }, 'password'],
    ['thiếu họ tên', { fullName: '   ' }, 'fullName'],
  ])('%s bị từ chối', async (_, override, field) => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...buyer, ...override });

    expect(res.status).toBe(422);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field }));
    expect(await prisma.user.count()).toBe(0);
  });

  it('không có nội dung gửi lên trả 422 thay vì lỗi 500', async () => {
    const res = await request(app).post('/api/auth/register');

    expect(res.status).toBe(422);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(() => request(app).post('/api/auth/register').send(buyer));

  it('đúng mật khẩu thì đặt cookie và trả thông tin tài khoản', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'MUA@example.com', password: buyer.password });

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: buyer.email, role: 'BUYER' });
    expect(tokenCookie(res)).toMatch(/HttpOnly/i);
  });

  it('sai mật khẩu trả 401', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: buyer.email, password: 'sai-mat-khau' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(tokenCookie(res)).toBeUndefined();
  });

  it('email không tồn tại trả cùng lỗi như sai mật khẩu', async () => {
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: buyer.email, password: 'sai-mat-khau' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: 'khong-co@example.com', password: buyer.password });

    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });
});

describe('GET /api/auth/me', () => {
  it('chưa đăng nhập trả 401', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('đã đăng nhập trả thông tin tài khoản hiện tại', async () => {
    const agent = await registerAgent(organizer);
    const res = await agent.get('/api/auth/me');

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: organizer.email, role: 'ORGANIZER' });
  });

  it('token bị sửa trả 401', async () => {
    const res = await request(app).get('/api/auth/me').set('Cookie', 'token=khong.hop.le');

    expect(res.status).toBe(401);
  });

  it('token ký bằng khoá khác trả 401', async () => {
    const forged = jwt.sign({ sub: '1', role: 'ADMIN' }, 'khoa-cua-ke-xau');
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${forged}`);

    expect(res.status).toBe(401);
  });

  it('token hết hạn trả 401', async () => {
    const expired = jwt.sign({ sub: '1', role: 'BUYER' }, config.jwtSecret, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${expired}`);

    expect(res.status).toBe(401);
  });

  it('tài khoản đã bị xoá trả 401 dù token còn hạn', async () => {
    const agent = await registerAgent(buyer);
    await prisma.user.deleteMany();

    const res = await agent.get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('xoá cookie, sau đó /me trả 401', async () => {
    const agent = await registerAgent(buyer);

    const res = await agent.post('/api/auth/logout');
    expect(res.status).toBe(204);

    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });
});

describe('phân quyền theo vai trò', () => {
  it('chưa đăng nhập trả 401', async () => {
    expect((await request(app).get('/api/chi-admin')).status).toBe(401);
  });

  it('sai vai trò trả 403', async () => {
    const agent = await registerAgent(buyer);
    const res = await agent.get('/api/chi-admin');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('đúng vai trò được vào', async () => {
    await seedAdmin(prisma, { email: 'admin@example.com', password: 'mat-khau-admin' });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: 'admin@example.com', password: 'mat-khau-admin' });

    expect((await agent.get('/api/chi-admin')).status).toBe(200);
  });

  it('route cho nhiều vai trò chấp nhận từng vai trò trong danh sách', async () => {
    const organizerAgent = await registerAgent(organizer);
    const buyerAgent = await registerAgent(buyer);

    expect((await organizerAgent.get('/api/btc-hoac-admin')).status).toBe(200);
    expect((await buyerAgent.get('/api/btc-hoac-admin')).status).toBe(403);
  });
});

import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../prisma/seed.js';
import { verifyPassword } from '../src/modules/identity/password.js';
import { prisma, resetDb } from './helpers/db.js';

const HOUR = 60 * 60 * 1000;

async function createOrganizer() {
  return prisma.user.create({
    data: { email: 'btc@example.com', passwordHash: 'x', fullName: 'Ban tổ chức', role: 'ORGANIZER' },
  });
}

async function createEvent(overrides = {}) {
  const organizer = await createOrganizer();
  return prisma.event.create({
    data: {
      organizerId: organizer.id,
      title: 'Đêm nhạc',
      description: 'Mô tả',
      venue: 'Hà Nội',
      startAt: new Date(Date.now() + 24 * HOUR),
      endAt: new Date(Date.now() + 27 * HOUR),
      ...overrides,
    },
  });
}

function ticketTypeData(eventId, overrides = {}) {
  return { eventId, name: 'Thường', price: 100_000, quantityTotal: 10, available: 10, ...overrides };
}

function orderData(userId, eventId, overrides = {}) {
  return {
    code: crypto.randomUUID(),
    userId,
    eventId,
    totalAmount: 100_000,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    ...overrides,
  };
}

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

describe('ràng buộc trên ticket_types', () => {
  it('chấp nhận hạng vé hợp lệ', async () => {
    const event = await createEvent();
    const ticketType = await prisma.ticketType.create({ data: ticketTypeData(event.id) });
    expect(ticketType.available).toBe(10);
  });

  it('từ chối available âm', async () => {
    const event = await createEvent();
    await expect(
      prisma.ticketType.create({ data: ticketTypeData(event.id, { available: -1 }) }),
    ).rejects.toThrow(/ticket_types_available_range/);
  });

  it('từ chối available lớn hơn quantity_total', async () => {
    const event = await createEvent();
    await expect(
      prisma.ticketType.create({ data: ticketTypeData(event.id, { available: 11 }) }),
    ).rejects.toThrow(/ticket_types_available_range/);
  });

  it('từ chối trừ vé xuống dưới 0 bằng UPDATE', async () => {
    const event = await createEvent();
    const ticketType = await prisma.ticketType.create({ data: ticketTypeData(event.id, { available: 1 }) });
    await expect(
      prisma.$executeRaw`UPDATE ticket_types SET available = available - 2 WHERE id = ${ticketType.id}`,
    ).rejects.toThrow(/ticket_types_available_range/);
  });

  it('từ chối giá dưới 10.000đ', async () => {
    const event = await createEvent();
    await expect(
      prisma.ticketType.create({ data: ticketTypeData(event.id, { price: 9_999 }) }),
    ).rejects.toThrow(/ticket_types_price_min/);
  });
});

describe('ràng buộc trên events', () => {
  it('từ chối sự kiện kết thúc trước khi bắt đầu', async () => {
    const startAt = new Date(Date.now() + 24 * HOUR);
    await expect(createEvent({ startAt, endAt: startAt })).rejects.toThrow(/events_end_after_start/);
  });
});

describe('một đơn đang giữ chỗ cho mỗi người mỗi sự kiện', () => {
  it('từ chối đơn PENDING thứ hai của cùng người cho cùng sự kiện', async () => {
    const event = await createEvent();
    await prisma.order.create({ data: orderData(event.organizerId, event.id) });

    await expect(
      prisma.order.create({ data: orderData(event.organizerId, event.id) }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('cho phép đơn PENDING mới khi đơn cũ đã hết hạn', async () => {
    const event = await createEvent();
    await prisma.order.create({ data: orderData(event.organizerId, event.id, { status: 'EXPIRED' }) });

    const order = await prisma.order.create({ data: orderData(event.organizerId, event.id) });
    expect(order.status).toBe('PENDING');
  });
});

describe('seed admin', () => {
  const admin = { email: 'Admin@Example.com', password: 'mat-khau-admin' };

  it('tạo tài khoản admin với mật khẩu đã băm', async () => {
    const user = await seedAdmin(prisma, admin);

    expect(user.role).toBe('ADMIN');
    expect(user.email).toBe('admin@example.com');
    expect(user.passwordHash).not.toContain(admin.password);
    expect(await verifyPassword(admin.password, user.passwordHash)).toBe(true);
  });

  it('chạy lại không tạo trùng và không đổi mật khẩu', async () => {
    const first = await seedAdmin(prisma, admin);
    const second = await seedAdmin(prisma, { ...admin, password: 'mat-khau-khac' });

    expect(second.id).toBe(first.id);
    expect(second.passwordHash).toBe(first.passwordHash);
    expect(await prisma.user.count()).toBe(1);
  });
});

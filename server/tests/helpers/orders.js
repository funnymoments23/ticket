import request from 'supertest';
import { signToken, TOKEN_COOKIE } from '../../src/modules/identity/token.js';
import { prisma } from './db.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Tạo thẳng trong cơ sở dữ liệu (không qua bcrypt) để dựng được hàng chục người mua trong tích tắc.
export async function createUser(role, index = 1) {
  const user = await prisma.user.create({
    data: { email: `${role.toLowerCase()}${index}@example.com`, passwordHash: 'x', fullName: `${role} ${index}`, role },
  });
  return { ...user, cookie: `${TOKEN_COOKIE}=${signToken(user)}` };
}

export function createBuyers(count) {
  return Promise.all(Array.from({ length: count }, (_, i) => createUser('BUYER', i + 1)));
}

// Sự kiện đã duyệt, đang mở bán, kèm các hạng vé. `available` mặc định bằng `quantityTotal`.
export function createEvent(organizerId, { ticketTypes = [{}], ...overrides } = {}) {
  return prisma.event.create({
    data: {
      organizerId,
      title: 'Đêm nhạc mùa đông',
      description: 'Một đêm nhạc acoustic.',
      venue: 'Nhà hát Lớn, Hà Nội',
      startAt: new Date(Date.now() + 7 * DAY),
      endAt: new Date(Date.now() + 7 * DAY + 3 * HOUR),
      status: 'APPROVED',
      ...overrides,
      ticketTypes: {
        create: ticketTypes.map((type, i) => {
          const quantityTotal = type.quantityTotal ?? 100;
          return { name: `Hạng ${i + 1}`, price: 150_000, quantityTotal, available: quantityTotal, ...type };
        }),
      },
    },
    include: { ticketTypes: { orderBy: { id: 'asc' } } },
  });
}

export function placeOrder(app, user, eventId, items) {
  return request(app).post('/api/orders').set('Cookie', user.cookie).send({ eventId, items });
}

export function cancelOrder(app, user, orderId) {
  return request(app).post(`/api/orders/${orderId}/cancel`).set('Cookie', user.cookie);
}

export async function availableOf(ticketTypeId) {
  return (await prisma.ticketType.findUnique({ where: { id: ticketTypeId } })).available;
}

import { prisma } from '../../src/db.js';

export { prisma };

// Xoá sạch dữ liệu giữa các ca kiểm thử.
export async function resetDb() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, events, ticket_types, orders, order_items, payments, tickets RESTART IDENTITY CASCADE',
  );
}

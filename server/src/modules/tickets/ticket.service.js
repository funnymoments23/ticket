import { prisma } from '../../db.js';

// Chỉ trả các trường người mua cần để hiện vé; không lộ thông tin nội bộ như người check-in.
export async function listTickets(userId) {
  const tickets = await prisma.ticket.findMany({
    where: { order: { userId } },
    select: {
      id: true,
      code: true,
      checkedInAt: true,
      event: { select: { id: true, title: true, venue: true, startAt: true, endAt: true } },
      ticketType: { select: { id: true, name: true } },
      order: { select: { id: true, code: true } },
    },
    orderBy: { id: 'asc' },
  });

  return tickets;
}

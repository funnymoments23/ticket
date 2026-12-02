import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { escapeLike } from '../../like.js';
import { saleState, saleWindow } from './sale-window.js';

// Những gì ai cũng xem được về một sự kiện. Mọi trường trả ra đều được liệt kê tường minh ở đây,
// để thông tin riêng (email nhà tổ chức, lý do từ chối, tổng số vé phát hành) không lọt ra ngoài.

const organizerName = { select: { fullName: true, organizationName: true } };

function toSummary(event) {
  return {
    id: event.id,
    title: event.title,
    venue: event.venue,
    bannerUrl: event.bannerUrl,
    startAt: event.startAt,
    endAt: event.endAt,
    organizerName: event.organizer.organizationName ?? event.organizer.fullName,
  };
}

function toPublicTicketType(ticketType, event, now) {
  const { opensAt, closesAt } = saleWindow(ticketType, event);
  return {
    id: ticketType.id,
    name: ticketType.name,
    price: ticketType.price,
    available: ticketType.available,
    saleOpensAt: opensAt,
    saleClosesAt: closesAt,
    saleState: saleState(ticketType, event, now),
  };
}

export async function listPublicEvents({ q, from, to, page, pageSize }) {
  const now = new Date();
  const where = {
    status: 'APPROVED',
    // Sự kiện đã kết thúc không còn gì để mua nên không hiện trong danh sách.
    endAt: { gt: now },
    ...((from || to) && { startAt: { ...(from && { gte: from }), ...(to && { lte: to }) } }),
    ...(q && {
      OR: [
        { title: { contains: escapeLike(q), mode: 'insensitive' } },
        { venue: { contains: escapeLike(q), mode: 'insensitive' } },
      ],
    }),
  };

  const [total, events] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({
      where,
      include: { organizer: organizerName, ticketTypes: { select: { price: true } } },
      orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    events: events.map((event) => ({
      ...toSummary(event),
      minPrice: event.ticketTypes.length > 0 ? Math.min(...event.ticketTypes.map((type) => type.price)) : null,
    })),
    total,
    page,
    pageSize,
  };
}

export async function getPublicEvent(eventId) {
  // Sự kiện chưa duyệt được coi như không tồn tại với người ngoài.
  const event = await prisma.event.findFirst({
    where: { id: eventId, status: 'APPROVED' },
    include: { organizer: organizerName, ticketTypes: { orderBy: { id: 'asc' } } },
  });
  if (!event) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy sự kiện.');

  const now = new Date();
  return {
    ...toSummary(event),
    description: event.description,
    ticketTypes: event.ticketTypes.map((ticketType) => toPublicTicketType(ticketType, event, now)),
  };
}

import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';

const orderInclude = {
  user: { select: { id: true, fullName: true, email: true } },
  items: {
    include: { ticketType: { select: { name: true } } },
    orderBy: { ticketTypeId: 'asc' },
  },
};

function notFoundEvent() {
  return new AppError(404, 'NOT_FOUND', 'Không tìm thấy sự kiện.');
}

// Sự kiện của nhà tổ chức khác được coi như không tồn tại (404),
// để không ai dò được mã sự kiện nào đang có.
async function findOwnEvent(organizerId, eventId, select) {
  const event = await prisma.event.findFirst({ where: { id: eventId, organizerId }, select });
  if (!event) throw notFoundEvent();
  return event;
}

export async function getEventStats(organizerId, eventId) {
  const event = await findOwnEvent(organizerId, eventId, {
    id: true,
    ticketTypes: {
      select: { id: true, name: true, price: true, quantityTotal: true },
      orderBy: { id: 'asc' },
    },
  });

  // Chỉ đơn PAID mới được tính vào vé đã bán và doanh thu (mục 7 của spec).
  // Doanh thu lấy theo đơn giá đã ghi trên đơn, không lấy giá hiện tại của hạng vé.
  const [soldRows, checkedInRows] = await Promise.all([
    prisma.$queryRaw`
      SELECT oi.ticket_type_id AS "ticketTypeId",
             SUM(oi.quantity) AS "sold",
             SUM(oi.quantity * oi.unit_price) AS "revenue"
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
       WHERE o.event_id = ${eventId}
         AND o.status = 'PAID'
       GROUP BY oi.ticket_type_id`,
    prisma.$queryRaw`
      SELECT t.ticket_type_id AS "ticketTypeId",
             COUNT(*) AS "checkedIn"
        FROM tickets t
        JOIN orders o ON o.id = t.order_id
       WHERE t.event_id = ${eventId}
         AND t.checked_in_at IS NOT NULL
         AND o.status = 'PAID'
       GROUP BY t.ticket_type_id`,
  ]);

  const soldByType = new Map(
    soldRows.map((row) => [
      row.ticketTypeId,
      { sold: Number(row.sold), revenue: Number(row.revenue) },
    ]),
  );
  const checkedInByType = new Map(checkedInRows.map((row) => [row.ticketTypeId, Number(row.checkedIn)]));

  const ticketTypes = event.ticketTypes.map((ticketType) => {
    const sold = soldByType.get(ticketType.id) ?? { sold: 0, revenue: 0 };
    return {
      id: ticketType.id,
      name: ticketType.name,
      price: ticketType.price,
      quantityTotal: ticketType.quantityTotal,
      sold: sold.sold,
      revenue: sold.revenue,
      checkedIn: checkedInByType.get(ticketType.id) ?? 0,
    };
  });

  const totals = ticketTypes.reduce(
    (sum, ticketType) => ({
      sold: sum.sold + ticketType.sold,
      revenue: sum.revenue + ticketType.revenue,
      checkedIn: sum.checkedIn + ticketType.checkedIn,
    }),
    { sold: 0, revenue: 0, checkedIn: 0 },
  );

  return { eventId: event.id, totals, ticketTypes };
}

export async function listEventOrders(organizerId, eventId) {
  await findOwnEvent(organizerId, eventId, { id: true });

  const orders = await prisma.order.findMany({
    where: { eventId },
    include: orderInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

  return orders.map((order) => ({
    id: order.id,
    code: order.code,
    status: order.status,
    totalAmount: order.totalAmount,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    buyer: order.user,
    items: order.items.map((item) => ({
      ticketTypeId: item.ticketTypeId,
      name: item.ticketType.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  }));
}

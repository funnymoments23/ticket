import { randomBytes } from 'node:crypto';
import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { saleState } from '../events/sale-window.js';
import { emitAvailability } from '../realtime/socket.js';
import { readAvailability, returnTickets, takeTickets } from './inventory.js';

export const HOLD_MINUTES = 10;

// Khi nhiều người cùng bấm đặt, các transaction xếp hàng chờ kết nối và chờ khoá dòng.
// Cho chờ lâu hơn mặc định của Prisma (2 giây) để người đến sau nhận 409 SOLD_OUT chứ không phải 500.
const TX_OPTIONS = { maxWait: 10_000, timeout: 10_000 };

const orderInclude = {
  event: { select: { id: true, title: true, venue: true, bannerUrl: true, startAt: true, endAt: true } },
  items: { include: { ticketType: { select: { name: true } } }, orderBy: { ticketTypeId: 'asc' } },
};

function toOrder(order) {
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    totalAmount: order.totalAmount,
    expiresAt: order.expiresAt,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    event: order.event,
    items: order.items.map((item) => ({
      ticketTypeId: item.ticketTypeId,
      name: item.ticketType.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
    })),
  };
}

function notFound(what) {
  return new AppError(404, 'NOT_FOUND', `Không tìm thấy ${what}.`);
}

// Mã đơn cũng là vnp_TxnRef nên chỉ gồm chữ và số.
function newOrderCode() {
  return randomBytes(8).toString('hex').toUpperCase();
}

// Chuyển một đơn đang giữ chỗ sang trạng thái kết thúc (CANCELLED hoặc EXPIRED) và trả vé về kho.
// Điều kiện status = 'PENDING' nằm ngay trong UPDATE: nếu huỷ, hết hạn và thanh toán cùng chạm
// một đơn thì chỉ một bên đổi được trạng thái, nên vé chỉ được trả đúng một lần.
// Trả null nếu đơn không còn PENDING; nếu không, trả số vé còn lại để phát sau khi commit.
export async function closePendingOrder(tx, orderId, status) {
  const { count } = await tx.order.updateMany({ where: { id: orderId, status: 'PENDING' }, data: { status } });
  if (count === 0) return null;

  const order = await tx.order.findUnique({ where: { id: orderId }, select: { eventId: true } });
  // Cùng thứ tự id tăng dần như lúc giữ vé để các transaction không khoá chéo nhau.
  const items = await tx.orderItem.findMany({ where: { orderId }, orderBy: { ticketTypeId: 'asc' } });
  for (const item of items) {
    await returnTickets(tx, item);
  }
  return {
    eventId: order.eventId,
    availability: await readAvailability(tx, items.map((item) => item.ticketTypeId)),
  };
}

// Giữ lại vé cho một đơn đã trả vé về kho (EXPIRED hoặc CANCELLED) nhưng sau đó lại được
// thanh toán thành công. Hoặc giữ được đủ mọi hạng vé, hoặc không giữ hạng nào: thiếu ở hạng
// nào thì trả lại những hạng vừa trừ trong cùng transaction. Trả false khi không còn đủ vé.
// Người gọi phải đang khoá dòng đơn (SELECT ... FOR UPDATE) để không giữ lại vé hai lần.
export async function retakeTickets(tx, order) {
  const items = await tx.orderItem.findMany({ where: { orderId: order.id }, orderBy: { ticketTypeId: 'asc' } });
  const taken = [];
  for (const item of items) {
    if (!(await takeTickets(tx, { eventId: order.eventId, ticketTypeId: item.ticketTypeId, quantity: item.quantity }))) {
      for (const done of taken) await returnTickets(tx, done);
      return false;
    }
    taken.push(item);
  }
  return true;
}

// Tác vụ quét đơn hết hạn chạy 30 giây một lần, nên một đơn đã quá hạn có thể vẫn còn PENDING.
// Dọn nó ngay tại đây để người mua không bị chặn bởi chính đơn cũ đã hết hạn của mình.
async function expireStaleHold(userId, eventId, now) {
  const stale = await prisma.order.findFirst({
    where: { userId, eventId, status: 'PENDING', expiresAt: { lte: now } },
    select: { id: true },
  });
  if (stale) {
    const closed = await prisma.$transaction((tx) => closePendingOrder(tx, stale.id, 'EXPIRED'), TX_OPTIONS);
    if (closed) emitAvailability(closed.eventId, closed.availability);
  }
}

// Chuyển mọi đơn giữ chỗ đã quá hạn sang EXPIRED và trả vé về kho. Trả về số đơn vừa hết hạn.
// Mỗi đơn một transaction riêng: một đơn lỗi không chặn các đơn còn lại, và lần quét sau sẽ thử lại nó.
// Chạy chồng lên nhau hoặc chạy lại đều an toàn vì closePendingOrder chỉ đổi được đơn còn PENDING.
export async function expireOverdueOrders(now = new Date(), { onError } = {}) {
  const overdue = await prisma.order.findMany({
    where: { status: 'PENDING', expiresAt: { lte: now } },
    select: { id: true },
    orderBy: { id: 'asc' },
  });

  let expired = 0;
  for (const { id } of overdue) {
    try {
      const closed = await prisma.$transaction((tx) => closePendingOrder(tx, id, 'EXPIRED'), TX_OPTIONS);
      if (closed) {
        expired += 1;
        emitAvailability(closed.eventId, closed.availability);
      }
    } catch (err) {
      if (!onError) throw err;
      onError(err);
    }
  }
  return expired;
}

function assertOnSale(ticketType, event, now) {
  const state = saleState(ticketType, event, now);
  if (state === 'NOT_STARTED') {
    throw new AppError(409, 'INVALID_STATE', `Hạng vé "${ticketType.name}" chưa mở bán.`);
  }
  if (state === 'ENDED') {
    throw new AppError(409, 'INVALID_STATE', `Hạng vé "${ticketType.name}" đã ngừng bán.`);
  }
  // SOLD_OUT không xét ở đây: câu UPDATE trong takeTickets mới là nơi quyết định còn vé hay không.
}

export async function createHold({ userId, eventId, items }) {
  const now = new Date();
  const sorted = [...items].sort((a, b) => a.ticketTypeId - b.ticketTypeId);

  // Sự kiện đã duyệt không đổi trạng thái, giá và thời gian bán được nữa (giả định 8),
  // nên các bước đọc này không cần khoá.
  const event = await prisma.event.findFirst({ where: { id: eventId, status: 'APPROVED' } });
  if (!event) throw notFound('sự kiện');

  const ticketTypes = await prisma.ticketType.findMany({
    where: { eventId, id: { in: sorted.map((item) => item.ticketTypeId) } },
  });
  const byId = new Map(ticketTypes.map((ticketType) => [ticketType.id, ticketType]));
  for (const { ticketTypeId } of sorted) {
    const ticketType = byId.get(ticketTypeId);
    if (!ticketType) throw notFound('hạng vé');
    assertOnSale(ticketType, event, now);
  }

  const totalAmount = sorted.reduce((sum, item) => sum + item.quantity * byId.get(item.ticketTypeId).price, 0);
  const expiresAt = new Date(now.getTime() + HOLD_MINUTES * 60 * 1000);

  await expireStaleHold(userId, eventId, now);

  const { orderId, availability } = await prisma.$transaction(async (tx) => {
    // Tạo đơn trước khi trừ vé. Chỉ mục unique một phần trên (user_id, event_id) WHERE status = 'PENDING'
    // chặn đơn giữ chỗ thứ hai; hai yêu cầu đồng thời của cùng một người thì yêu cầu sau chờ ở đây
    // cho tới khi yêu cầu trước commit, rồi không chèn được dòng nào.
    const inserted = await tx.$queryRaw`
      INSERT INTO orders (code, user_id, event_id, status, total_amount, expires_at, updated_at)
      VALUES (${newOrderCode()}, ${userId}, ${eventId}, 'PENDING', ${totalAmount}, ${expiresAt}, now())
      ON CONFLICT (user_id, event_id) WHERE status = 'PENDING' DO NOTHING
      RETURNING id`;
    if (inserted.length === 0) {
      throw new AppError(409, 'HOLD_EXISTS', 'Bạn đang có một đơn giữ chỗ cho sự kiện này. Hãy thanh toán hoặc huỷ đơn đó trước.');
    }
    const [{ id }] = inserted;

    // Theo id tăng dần để hai đơn cùng mua nhiều hạng vé không khoá chéo nhau (deadlock).
    for (const { ticketTypeId, quantity } of sorted) {
      if (!(await takeTickets(tx, { eventId, ticketTypeId, quantity }))) {
        // Ném lỗi làm cả transaction bị huỷ: đơn vừa tạo và các hạng vé đã trừ đều được hoàn lại.
        throw new AppError(409, 'SOLD_OUT', `Hạng vé "${byId.get(ticketTypeId).name}" không còn đủ số lượng.`);
      }
    }

    await tx.orderItem.createMany({
      data: sorted.map(({ ticketTypeId, quantity }) => ({
        orderId: id,
        ticketTypeId,
        quantity,
        unitPrice: byId.get(ticketTypeId).price,
      })),
    });
    return {
      orderId: id,
      availability: await readAvailability(tx, sorted.map((item) => item.ticketTypeId)),
    };
  }, TX_OPTIONS);

  emitAvailability(eventId, availability);
  return getOrder(userId, orderId);
}

export async function listOrders(userId) {
  const orders = await prisma.order.findMany({
    where: { userId },
    include: orderInclude,
    orderBy: { id: 'desc' },
  });
  return orders.map(toOrder);
}

// Đơn của người khác được coi như không tồn tại.
export async function getOrder(userId, orderId) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId }, include: orderInclude });
  if (!order) throw notFound('đơn hàng');
  return toOrder(order);
}

export async function cancelOrder(userId, orderId) {
  const closed = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({ where: { id: orderId, userId }, select: { id: true } });
    if (!order) throw notFound('đơn hàng');

    const done = await closePendingOrder(tx, order.id, 'CANCELLED');
    if (!done) {
      throw new AppError(409, 'INVALID_STATE', 'Chỉ huỷ được đơn đang giữ chỗ và chưa thanh toán.');
    }
    return done;
  }, TX_OPTIONS);
  emitAvailability(closed.eventId, closed.availability);

  return getOrder(userId, orderId);
}

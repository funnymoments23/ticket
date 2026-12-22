import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { escapeLike } from '../../like.js';
import { initialAvailability, readAvailability, resizeTicketType } from '../orders/inventory.js';
import { emitAvailability } from '../realtime/socket.js';
import { lockOwnEvent } from './event-lock.js';

const MAX_TICKET_TYPES_PER_EVENT = 20;

export function toTicketType(ticketType) {
  return {
    id: ticketType.id,
    eventId: ticketType.eventId,
    name: ticketType.name,
    price: ticketType.price,
    quantityTotal: ticketType.quantityTotal,
    available: ticketType.available,
    saleStartAt: ticketType.saleStartAt,
    saleEndAt: ticketType.saleEndAt,
  };
}

function notFound(what) {
  return new AppError(404, 'NOT_FOUND', `Không tìm thấy ${what}.`);
}

function invalid(field, message) {
  return new AppError(422, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', [{ field, message }]);
}

function invalidState(message) {
  return new AppError(409, 'INVALID_STATE', message);
}

function assertSaleWindow({ saleStartAt, saleEndAt }) {
  if (saleStartAt && saleEndAt && saleEndAt <= saleStartAt) {
    throw invalid('saleEndAt', 'Thời gian đóng bán phải sau thời gian mở bán.');
  }
}

async function assertNameFree(tx, eventId, name, exceptId) {
  const clash = await tx.ticketType.findFirst({
    where: {
      eventId,
      name: { equals: escapeLike(name), mode: 'insensitive' },
      ...(exceptId && { id: { not: exceptId } }),
    },
  });
  if (clash) throw invalid('name', 'Sự kiện này đã có hạng vé cùng tên.');
}

function sameValue(a, b) {
  return a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b;
}

export function addTicketType(organizerId, eventId, input) {
  return prisma.$transaction(async (tx) => {
    const event = await lockOwnEvent(tx, organizerId, eventId);

    if (event.status === 'PENDING_REVIEW') {
      throw invalidState('Sự kiện đang chờ duyệt nên chưa thêm được hạng vé.');
    }
    if (event.status === 'APPROVED') {
      throw invalidState('Sự kiện đã được duyệt nên không thêm được hạng vé mới.');
    }

    assertSaleWindow(input);
    if ((await tx.ticketType.count({ where: { eventId } })) >= MAX_TICKET_TYPES_PER_EVENT) {
      throw invalid('name', `Mỗi sự kiện có tối đa ${MAX_TICKET_TYPES_PER_EVENT} hạng vé.`);
    }
    await assertNameFree(tx, eventId, input.name);

    const ticketType = await tx.ticketType.create({
      data: { ...input, eventId, available: initialAvailability(input.quantityTotal) },
    });
    return toTicketType(ticketType);
  });
}

// Tìm hạng vé rồi khoá sự kiện chứa nó. Hạng vé thuộc sự kiện của người khác trả 404.
async function lockOwnTicketType(tx, organizerId, ticketTypeId) {
  const found = await tx.ticketType.findUnique({ where: { id: ticketTypeId } });
  if (!found) throw notFound('hạng vé');

  let event;
  try {
    event = await lockOwnEvent(tx, organizerId, found.eventId);
  } catch {
    throw notFound('hạng vé');
  }

  // Đọc lại sau khi đã khoá, phòng khi hạng vé vừa bị sửa hoặc xoá.
  const ticketType = await tx.ticketType.findUnique({ where: { id: ticketTypeId } });
  if (!ticketType) throw notFound('hạng vé');
  return { event, ticketType };
}

export async function updateTicketType(organizerId, ticketTypeId, input) {
  const result = await prisma.$transaction(async (tx) => {
    const { event, ticketType } = await lockOwnTicketType(tx, organizerId, ticketTypeId);

    // Chỉ tính những trường thật sự đổi giá trị, để form gửi lại nguyên giá trị cũ không bị từ chối.
    const changes = Object.fromEntries(
      Object.entries(input).filter(([field, value]) => value !== undefined && !sameValue(value, ticketType[field])),
    );
    const changed = Object.keys(changes);

    if (event.status === 'PENDING_REVIEW' && changed.length > 0) {
      throw invalidState('Sự kiện đang chờ duyệt nên chưa sửa được hạng vé.');
    }
    if (event.status === 'APPROVED') {
      // Giả định 8 của spec: sau khi duyệt chỉ còn tăng được số lượng vé.
      if (changed.some((field) => field !== 'quantityTotal')) {
        throw invalidState('Sự kiện đã được duyệt, chỉ còn tăng được số lượng vé.');
      }
      if (changes.quantityTotal < ticketType.quantityTotal) {
        throw invalidState('Sự kiện đã được duyệt nên không giảm được số lượng vé.');
      }
    }

    assertSaleWindow({ ...ticketType, ...changes });
    if (changes.name) await assertNameFree(tx, ticketType.eventId, changes.name, ticketType.id);

    const { quantityTotal, ...rest } = changes;
    if (quantityTotal !== undefined && !(await resizeTicketType(tx, ticketType.id, quantityTotal))) {
      throw invalid('quantityTotal', 'Số lượng vé không được nhỏ hơn số vé đã bán hoặc đang được giữ.');
    }
    if (Object.keys(rest).length > 0) {
      await tx.ticketType.update({ where: { id: ticketType.id }, data: rest });
    }

    const updated = await tx.ticketType.findUnique({ where: { id: ticketType.id } });
    return {
      eventId: ticketType.eventId,
      ticketType: toTicketType(updated),
      availability: quantityTotal === undefined ? [] : await readAvailability(tx, [ticketType.id]),
    };
  });

  if (result.availability.length > 0) emitAvailability(result.eventId, result.availability);
  return result.ticketType;
}

export function deleteTicketType(organizerId, ticketTypeId) {
  return prisma.$transaction(async (tx) => {
    const { event, ticketType } = await lockOwnTicketType(tx, organizerId, ticketTypeId);

    if (event.status === 'PENDING_REVIEW') {
      throw invalidState('Sự kiện đang chờ duyệt nên chưa xoá được hạng vé.');
    }
    if (event.status === 'APPROVED') {
      throw invalidState('Sự kiện đã được duyệt nên không xoá được hạng vé.');
    }

    await tx.ticketType.delete({ where: { id: ticketType.id } });
  });
}

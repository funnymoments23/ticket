import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';

const ticketSelect = {
  id: true,
  code: true,
  eventId: true,
  checkedInAt: true,
  ticketType: { select: { id: true, name: true } },
};

function toCheckedInTicket(ticket) {
  return {
    id: ticket.id,
    code: ticket.code,
    checkedInAt: ticket.checkedInAt,
    ticketType: ticket.ticketType,
  };
}

// Sự kiện của nhà tổ chức khác được coi như không tồn tại (404 thay vì 403).
async function assertOwnEvent(organizerId, eventId) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId },
    select: { id: true },
  });
  if (!event) throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy sự kiện.');
}

export async function checkIn(organizerId, eventId, code) {
  await assertOwnEvent(organizerId, eventId);

  // Câu lệnh nguyên tử theo mục 6.4 của spec: hai yêu cầu đồng thời chỉ một yêu cầu
  // nhận count = 1; yêu cầu còn lại chờ khoá dòng rồi thấy checked_in_at đã khác NULL.
  const updated = await prisma.$executeRaw`
    UPDATE tickets
       SET checked_in_at = now(), checked_in_by = ${organizerId}
     WHERE code = ${code} AND event_id = ${eventId} AND checked_in_at IS NULL`;

  const ticket = await prisma.ticket.findUnique({ where: { code }, select: ticketSelect });

  if (updated === 1) return toCheckedInTicket(ticket);

  if (!ticket) {
    throw new AppError(404, 'TICKET_NOT_FOUND', 'Không tìm thấy vé với mã này.');
  }
  if (ticket.eventId !== eventId) {
    throw new AppError(409, 'TICKET_WRONG_EVENT', 'Vé này không thuộc sự kiện đang check-in.');
  }
  if (ticket.checkedInAt) {
    throw new AppError(
      409,
      'ALREADY_CHECKED_IN',
      'Vé đã được check-in trước đó.',
      undefined,
      { checkedInAt: ticket.checkedInAt },
    );
  }

  // Chỉ xảy ra nếu vé vừa đổi trạng thái giữa hai câu lệnh (ví dụ bị xoá tay).
  throw new AppError(409, 'INVALID_STATE', 'Vé vừa thay đổi, vui lòng thử lại.');
}

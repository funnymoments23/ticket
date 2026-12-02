import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { lockEvent, lockOwnEvent } from './event-lock.js';
import { getOwnEvent, toOrganizerEvent } from './event.service.js';

// Vòng đời: DRAFT → PENDING_REVIEW → APPROVED hoặc REJECTED; REJECTED gửi lại được.

function invalidState(message) {
  return new AppError(409, 'INVALID_STATE', message);
}

const reviewInclude = {
  ticketTypes: { orderBy: { id: 'asc' } },
  organizer: { select: { id: true, fullName: true, organizationName: true, email: true } },
};

function toReviewEvent(event) {
  return {
    ...toOrganizerEvent(event),
    reviewedAt: event.reviewedAt,
    organizer: event.organizer,
  };
}

export async function submitOwnEvent(organizerId, eventId) {
  await prisma.$transaction(async (tx) => {
    const event = await lockOwnEvent(tx, organizerId, eventId);

    if (event.status === 'PENDING_REVIEW') throw invalidState('Sự kiện đã được gửi và đang chờ duyệt.');
    if (event.status === 'APPROVED') throw invalidState('Sự kiện đã được duyệt.');
    if (event.startAt <= new Date()) {
      throw invalidState('Thời gian bắt đầu phải ở tương lai. Hãy sửa thời gian rồi gửi duyệt lại.');
    }
    if ((await tx.ticketType.count({ where: { eventId } })) === 0) {
      throw invalidState('Sự kiện cần ít nhất một hạng vé trước khi gửi duyệt.');
    }

    await tx.event.update({
      where: { id: eventId },
      data: { status: 'PENDING_REVIEW', rejectReason: null, reviewedById: null, reviewedAt: null },
    });
  });
  return getOwnEvent(organizerId, eventId);
}

export async function listForReview(status) {
  const events = await prisma.event.findMany({
    where: { status },
    include: reviewInclude,
    // Hàng chờ duyệt: gửi trước duyệt trước. Các danh sách còn lại: vừa xử lý xong xếp trên.
    orderBy:
      status === 'PENDING_REVIEW' ? [{ updatedAt: 'asc' }, { id: 'asc' }] : [{ reviewedAt: 'desc' }, { id: 'desc' }],
  });
  return events.map(toReviewEvent);
}

// Khoá sự kiện rồi mới kiểm tra trạng thái, nên duyệt và từ chối cùng lúc
// thì yêu cầu đến sau thấy trạng thái đã đổi và bị từ chối.
async function review(adminId, eventId, decide) {
  await prisma.$transaction(async (tx) => {
    const event = await lockEvent(tx, eventId);
    if (event.status !== 'PENDING_REVIEW') {
      throw invalidState('Sự kiện này không ở trạng thái chờ duyệt.');
    }
    await tx.event.update({
      where: { id: eventId },
      data: { ...decide(event), reviewedById: adminId, reviewedAt: new Date() },
    });
  });
  const event = await prisma.event.findUnique({ where: { id: eventId }, include: reviewInclude });
  return toReviewEvent(event);
}

export function approveEvent(adminId, eventId) {
  return review(adminId, eventId, (event) => {
    if (event.startAt <= new Date()) {
      throw invalidState('Sự kiện đã qua thời gian bắt đầu nên không duyệt được. Hãy từ chối kèm lý do.');
    }
    return { status: 'APPROVED', rejectReason: null };
  });
}

export function rejectEvent(adminId, eventId, reason) {
  return review(adminId, eventId, () => ({ status: 'REJECTED', rejectReason: reason }));
}

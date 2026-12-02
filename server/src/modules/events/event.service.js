import { prisma } from '../../db.js';
import { AppError } from '../../errors/app-error.js';
import { deleteBanner, saveBanner } from './banner.js';
import { toTicketType } from './ticket-type.service.js';

// Những trường nhà tổ chức được sửa ở từng trạng thái (giả định 8 của spec).
// Đang chờ duyệt thì khoá hoàn toàn để admin duyệt đúng thứ mình đã đọc.
const ALL_FIELDS = ['title', 'description', 'venue', 'startAt', 'endAt'];
const EDITABLE_FIELDS = {
  DRAFT: ALL_FIELDS,
  REJECTED: ALL_FIELDS,
  PENDING_REVIEW: [],
  APPROVED: ['description'],
};
const BANNER_EDITABLE = ['DRAFT', 'REJECTED', 'APPROVED'];

export function toOrganizerEvent(event) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    venue: event.venue,
    bannerUrl: event.bannerUrl,
    startAt: event.startAt,
    endAt: event.endAt,
    status: event.status,
    rejectReason: event.rejectReason,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
    // Chỉ có khi truy vấn tải kèm hạng vé (trang chi tiết); danh sách thì không cần.
    ...(event.ticketTypes && { ticketTypes: event.ticketTypes.map(toTicketType) }),
  };
}

function notFound() {
  return new AppError(404, 'NOT_FOUND', 'Không tìm thấy sự kiện.');
}

function invalid(field, message) {
  return new AppError(422, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ.', [{ field, message }]);
}

function assertSchedule({ startAt, endAt }, { startChanged }) {
  if (startChanged && startAt <= new Date()) {
    throw invalid('startAt', 'Thời gian bắt đầu phải ở tương lai.');
  }
  if (endAt <= startAt) {
    throw invalid('endAt', 'Thời gian kết thúc phải sau thời gian bắt đầu.');
  }
}

// Sự kiện của nhà tổ chức khác được coi như không tồn tại (404 thay vì 403),
// để không ai dò được mã sự kiện nào đang có.
async function findOwnEvent(organizerId, eventId) {
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizerId },
    include: { ticketTypes: { orderBy: { id: 'asc' } } },
  });
  if (!event) throw notFound();
  return event;
}

export async function listOwnEvents(organizerId) {
  const events = await prisma.event.findMany({
    where: { organizerId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return events.map(toOrganizerEvent);
}

export async function getOwnEvent(organizerId, eventId) {
  return toOrganizerEvent(await findOwnEvent(organizerId, eventId));
}

export async function createEvent(organizerId, input) {
  assertSchedule(input, { startChanged: true });
  const event = await prisma.event.create({
    data: { ...input, organizerId },
    include: { ticketTypes: true },
  });
  return toOrganizerEvent(event);
}

export async function updateOwnEvent(organizerId, eventId, changes) {
  const event = await findOwnEvent(organizerId, eventId);

  const locked = Object.keys(changes).filter((field) => !EDITABLE_FIELDS[event.status].includes(field));
  if (locked.length > 0) {
    throw new AppError(
      409,
      'INVALID_STATE',
      event.status === 'PENDING_REVIEW'
        ? 'Sự kiện đang chờ duyệt nên chưa sửa được.'
        : 'Sự kiện đã được duyệt, chỉ còn sửa được phần mô tả.',
    );
  }

  assertSchedule(
    { startAt: changes.startAt ?? event.startAt, endAt: changes.endAt ?? event.endAt },
    { startChanged: changes.startAt !== undefined && changes.startAt.getTime() !== event.startAt.getTime() },
  );

  // Điều kiện status trong WHERE chặn trường hợp trạng thái vừa đổi
  // (ví dụ vừa được gửi duyệt) giữa lúc đọc và lúc ghi.
  const { count } = await prisma.event.updateMany({
    where: { id: event.id, organizerId, status: event.status },
    data: changes,
  });
  if (count === 0) {
    throw new AppError(409, 'INVALID_STATE', 'Sự kiện vừa đổi trạng thái, vui lòng tải lại trang.');
  }
  return getOwnEvent(organizerId, eventId);
}

// Kiểm tra quyền và trạng thái trước khi nhận file, để không đọc file của yêu cầu sẽ bị từ chối.
export async function assertBannerEditable(organizerId, eventId) {
  const event = await findOwnEvent(organizerId, eventId);
  if (!BANNER_EDITABLE.includes(event.status)) {
    throw new AppError(409, 'INVALID_STATE', 'Sự kiện đang chờ duyệt nên chưa đổi được ảnh bìa.');
  }
  return event;
}

export async function replaceBanner(organizerId, eventId, buffer) {
  const event = await assertBannerEditable(organizerId, eventId);
  const bannerUrl = await saveBanner(buffer);

  const { count } = await prisma.event.updateMany({
    where: { id: event.id, organizerId, status: event.status },
    data: { bannerUrl },
  });
  if (count === 0) {
    await deleteBanner(bannerUrl);
    throw new AppError(409, 'INVALID_STATE', 'Sự kiện vừa đổi trạng thái, vui lòng tải lại trang.');
  }

  await deleteBanner(event.bannerUrl);
  return getOwnEvent(organizerId, eventId);
}

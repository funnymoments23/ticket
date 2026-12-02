// Nhãn hiển thị và quy tắc sửa theo trạng thái sự kiện.
// Quy tắc sửa ở đây chỉ để khoá ô nhập cho dễ hiểu; máy chủ mới là nơi quyết định
// (xem server/src/modules/events/event.service.js).

const statuses = {
  DRAFT: { label: 'Bản nháp', color: 'default' },
  PENDING_REVIEW: { label: 'Chờ duyệt', color: 'gold' },
  APPROVED: { label: 'Đã duyệt', color: 'green' },
  REJECTED: { label: 'Bị từ chối', color: 'red' },
}

export function eventStatus(status) {
  return statuses[status] ?? { label: status, color: 'default' }
}

const ALL_FIELDS = ['title', 'description', 'venue', 'startAt', 'endAt']

export function editableFields(status) {
  if (status === 'PENDING_REVIEW') return []
  if (status === 'APPROVED') return ['description']
  return ALL_FIELDS
}

export function canEditBanner(status) {
  return status !== 'PENDING_REVIEW'
}

// Chỉ bản nháp và sự kiện bị từ chối mới gửi duyệt được.
export function canSubmit(status) {
  return status === 'DRAFT' || status === 'REJECTED'
}

// Lý do sự kiện chưa gửi duyệt được, hoặc null nếu đã sẵn sàng.
export function submitBlocker(event, now = new Date()) {
  if (!event.ticketTypes?.length) return 'Sự kiện cần ít nhất một hạng vé trước khi gửi duyệt.'
  if (new Date(event.startAt) <= now) return 'Thời gian bắt đầu đã qua. Hãy sửa thời gian trước khi gửi duyệt.'
  return null
}

// Việc được làm với hạng vé ở từng trạng thái sự kiện.
// Sau khi duyệt chỉ còn tăng được số lượng vé (giả định 8 của spec).
const ALL_TICKET_TYPE_FIELDS = ['name', 'price', 'quantityTotal', 'saleStartAt', 'saleEndAt']

export function ticketTypeRules(status) {
  if (status === 'PENDING_REVIEW') return { canAdd: false, canDelete: false, editable: [] }
  if (status === 'APPROVED') return { canAdd: false, canDelete: false, editable: ['quantityTotal'] }
  return { canAdd: true, canDelete: true, editable: ALL_TICKET_TYPE_FIELDS }
}

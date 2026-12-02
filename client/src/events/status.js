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

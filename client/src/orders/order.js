// Quy tắc hiển thị đơn hàng và giỏ chọn vé, tách khỏi giao diện để kiểm thử được.
// Máy chủ mới là nơi quyết định (xem server/src/modules/orders/order.service.js);
// ở đây chỉ giúp người dùng không gửi lên thứ chắc chắn bị từ chối.

// Giả định 6 của spec: mỗi đơn tối đa 10 vé.
export const MAX_TICKETS_PER_ORDER = 10

const statuses = {
  PENDING: { label: 'Đang giữ chỗ', color: 'gold' },
  PAID: { label: 'Đã thanh toán', color: 'green' },
  EXPIRED: { label: 'Hết hạn', color: 'default' },
  CANCELLED: { label: 'Đã huỷ', color: 'default' },
  LATE_PAYMENT: { label: 'Thanh toán trễ, chờ xử lý', color: 'red' },
}

export function orderStatus(status) {
  return statuses[status] ?? { label: status, color: 'default' }
}

export function remainingMs(order, now) {
  return Math.max(0, new Date(order.expiresAt).getTime() - now)
}

// Máy chủ quét đơn hết hạn 30 giây một lần, nên một đơn có thể vẫn là PENDING dù đã quá hạn.
// Với người dùng thì đơn đó đã hết hạn rồi.
export function effectiveStatus(order, now) {
  return order.status === 'PENDING' && remainingMs(order, now) === 0 ? 'EXPIRED' : order.status
}

// "09:05". Làm tròn lên để đồng hồ chỉ về 00:00 đúng lúc hết hạn.
export function formatCountdown(ms) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

// Đơn đang giữ chỗ còn hạn của người mua cho một sự kiện, nếu có.
export function activeHold(orders, eventId, now) {
  return orders.find((order) => order.event.id === eventId && effectiveStatus(order, now) === 'PENDING') ?? null
}

export function ticketCount(order) {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

// --- Giỏ chọn vé: quantities là { [ticketTypeId]: số lượng } ---

function isBuyable(ticketType) {
  return ticketType.saleState === 'ON_SALE' && ticketType.available > 0
}

// Số lượng thật sự đặt được: bỏ hạng vé không còn bán, không vượt số vé còn lại
// và không vượt 10 vé cả đơn. Dùng sau mỗi lần số vé còn lại được tải lại.
export function clampSelection(ticketTypes, quantities) {
  const result = {}
  let left = MAX_TICKETS_PER_ORDER
  for (const ticketType of ticketTypes) {
    const wanted = Math.floor(Number(quantities[ticketType.id]) || 0)
    if (!isBuyable(ticketType) || wanted <= 0) continue
    const quantity = Math.min(wanted, ticketType.available, left)
    if (quantity > 0) {
      result[ticketType.id] = quantity
      left -= quantity
    }
  }
  return result
}

// Số vé tối đa chọn được cho một hạng vé, tính cả các hạng vé khác đang chọn.
export function maxQuantity(ticketType, selection) {
  if (!isBuyable(ticketType)) return 0
  const others = selectionCount(selection) - (selection[ticketType.id] ?? 0)
  return Math.max(0, Math.min(ticketType.available, MAX_TICKETS_PER_ORDER - others))
}

export function selectionCount(selection) {
  return Object.values(selection).reduce((sum, quantity) => sum + quantity, 0)
}

export function selectionAmount(ticketTypes, selection) {
  return ticketTypes.reduce((sum, ticketType) => sum + (selection[ticketType.id] ?? 0) * ticketType.price, 0)
}

export function selectionItems(selection) {
  return Object.entries(selection).map(([ticketTypeId, quantity]) => ({ ticketTypeId: Number(ticketTypeId), quantity }))
}

// Lời giải thích cho lỗi khi giữ vé. Hết vé là tình huống bình thường nên có thông báo riêng, dễ hiểu.
export function holdErrorInfo(error) {
  switch (error?.code) {
    case 'SOLD_OUT':
      return {
        type: 'warning',
        title: 'Không còn đủ vé',
        description: `${error.message} Có người vừa giữ vé trước bạn. Số vé còn lại đã được cập nhật, bạn hãy chọn lại.`,
      }
    case 'HOLD_EXISTS':
      return {
        type: 'info',
        title: 'Bạn đang có một đơn giữ chỗ cho sự kiện này',
        description: 'Hãy thanh toán hoặc huỷ đơn đó trước khi đặt đơn mới.',
      }
    case 'INVALID_STATE':
      return { type: 'warning', title: 'Hạng vé này hiện không bán', description: error.message }
    case 'UNAUTHENTICATED':
      return { type: 'warning', title: 'Phiên đăng nhập đã hết hạn', description: 'Hãy đăng nhập lại để đặt vé.' }
    default:
      return { type: 'error', title: 'Chưa giữ được vé', description: error?.message ?? 'Đã có lỗi xảy ra, vui lòng thử lại.' }
  }
}

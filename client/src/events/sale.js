import { formatDateTime } from '../utils/datetime.js'
import { groupThousands } from '../utils/money.js'

const LOW_STOCK = 10

// Dòng chữ và màu mô tả tình trạng bán của một hạng vé trên trang công khai.
// Tình trạng (saleState) do máy chủ tính; ở đây chỉ đổi nó thành lời.
export function saleStateInfo(ticketType) {
  switch (ticketType.saleState) {
    case 'ON_SALE':
      return ticketType.available <= LOW_STOCK
        ? { text: `Chỉ còn ${ticketType.available} vé`, color: 'orange', canBuy: true }
        : { text: `Còn ${groupThousands(ticketType.available)} vé`, color: 'green', canBuy: true }
    case 'SOLD_OUT':
      return { text: 'Hết vé', color: 'red', canBuy: false }
    case 'NOT_STARTED':
      return { text: `Mở bán lúc ${formatDateTime(ticketType.saleOpensAt)}`, color: 'default', canBuy: false }
    default:
      return { text: 'Đã đóng bán', color: 'default', canBuy: false }
  }
}

// Cập nhật số vé còn lại của một hạng vé từ sự kiện Socket.IO `availability`.
// Trạng thái chưa mở bán hoặc đã đóng bán không đổi theo số vé; còn lại thì ON_SALE/SOLD_OUT
// phụ thuộc vào còn vé hay không, giống quy tắc saleState của máy chủ.
export function applyAvailability(event, update) {
  if (!event || !Array.isArray(event.ticketTypes) || !update) return event
  const index = event.ticketTypes.findIndex((ticketType) => ticketType.id === update.ticketTypeId)
  if (index === -1) return event

  const current = event.ticketTypes[index]
  if (!Number.isInteger(update.available) || update.available < 0 || current.available === update.available) {
    return event
  }

  const fixedState = current.saleState === 'NOT_STARTED' || current.saleState === 'ENDED'
  const saleState = fixedState ? current.saleState : update.available > 0 ? 'ON_SALE' : 'SOLD_OUT'
  const ticketTypes = [...event.ticketTypes]
  ticketTypes[index] = { ...current, available: update.available, saleState }
  return { ...event, ticketTypes }
}

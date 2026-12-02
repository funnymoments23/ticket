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

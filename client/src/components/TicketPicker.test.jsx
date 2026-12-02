import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import TicketPicker from './TicketPicker.jsx'

const ticketTypes = [
  { id: 1, name: 'Thường', price: 150000, available: 40, saleOpensAt: null, saleState: 'ON_SALE' },
  { id: 2, name: 'VIP', price: 500000, available: 0, saleOpensAt: null, saleState: 'SOLD_OUT' },
]
const soldOut = ticketTypes.map((ticketType) => ({ ...ticketType, available: 0, saleState: 'SOLD_OUT' }))

function render(props) {
  return renderToString(<TicketPicker ticketTypes={ticketTypes} {...props} />)
}

describe('TicketPicker', () => {
  it('chế độ chỉ xem: hiện hạng vé, không có ô chọn số lượng hay nút đặt', () => {
    const html = render({ mode: 'view' })

    expect(html).toContain('Còn 40 vé')
    expect(html).toContain('Hết vé')
    expect(html).not.toContain('Số lượng vé')
    expect(html).not.toContain('Giữ vé')
    expect(html).not.toContain('Đăng nhập để đặt vé')
  })

  it('người mua: có ô chọn số lượng cho hạng vé còn bán, không có cho hạng vé đã hết', () => {
    const html = render({ mode: 'buyer' })

    expect(html).toContain('aria-label="Số lượng vé Thường"')
    expect(html).not.toContain('aria-label="Số lượng vé VIP"')
    expect(html).toContain('Giữ vé')
    expect(html).toContain('Tổng cộng')
    expect(html).toContain('Mỗi đơn tối đa')
  })

  it('người mua nhưng mọi hạng vé đã hết: không còn gì để chọn', () => {
    const html = renderToString(<TicketPicker ticketTypes={soldOut} mode="buyer" />)

    expect(html).not.toContain('Số lượng vé')
    expect(html).not.toContain('Giữ vé')
  })

  it('khách chưa đăng nhập: mời đăng nhập, không có ô chọn số lượng', () => {
    const html = render({ mode: 'guest' })

    expect(html).toContain('Đăng nhập để đặt vé')
    expect(html).not.toContain('Số lượng vé')
    expect(renderToString(<TicketPicker ticketTypes={soldOut} mode="guest" />)).not.toContain('Đăng nhập để đặt vé')
  })

  it('hết vé lúc bấm đặt: hiện thông báo rõ ràng thay vì lỗi chung', () => {
    const html = render({
      mode: 'buyer',
      error: { code: 'SOLD_OUT', message: 'Hạng vé "Thường" không còn đủ số lượng.' },
    })

    expect(html).toContain('Không còn đủ vé')
    expect(html).toContain('Hạng vé &quot;Thường&quot; không còn đủ số lượng.')
    expect(html).toContain('chọn lại')
  })

  it('đang có đơn giữ chỗ: hiện thông báo thay cho phần chọn vé', () => {
    const html = render({ mode: 'buyer', notice: <p>Bạn đang giữ vé cho sự kiện này</p> })

    expect(html).toContain('Bạn đang giữ vé cho sự kiện này')
    expect(html).not.toContain('Số lượng vé')
    expect(html).not.toContain('Giữ vé')
  })
})

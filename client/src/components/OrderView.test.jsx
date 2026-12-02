import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import OrderView from './OrderView.jsx'

const NOW = Date.parse('2026-12-10T03:00:00.000Z')

const order = {
  id: 5,
  code: 'A1B2C3D4E5F60718',
  status: 'PENDING',
  totalAmount: 1450000,
  expiresAt: new Date(NOW + 9 * 60 * 1000 + 5000).toISOString(),
  paidAt: null,
  createdAt: new Date(NOW - 55 * 1000).toISOString(),
  event: {
    id: 12,
    title: 'Đêm nhạc mùa đông',
    venue: 'Nhà hát Lớn, Hà Nội',
    bannerUrl: null,
    startAt: '2027-01-20T12:00:00.000Z',
    endAt: '2027-01-20T15:00:00.000Z',
  },
  items: [
    { ticketTypeId: 1, name: 'VIP', quantity: 2, unitPrice: 500000 },
    { ticketTypeId: 2, name: 'Thường', quantity: 3, unitPrice: 150000 },
  ],
}

function render(overrides = {}, now = NOW) {
  return renderToString(
    <MemoryRouter>
      <OrderView order={{ ...order, ...overrides }} now={now} actions={<button>Huỷ đơn</button>} />
    </MemoryRouter>,
  )
}

describe('OrderView', () => {
  it('đơn đang giữ chỗ: hiện đồng hồ đếm theo expiresAt, các hạng vé, tổng tiền và nút thao tác', () => {
    const html = render()

    expect(html).toContain('A1B2C3D4E5F60718')
    expect(html).toContain('Đang giữ chỗ')
    expect(html).toContain('09:05')
    expect(html).toContain('Đêm nhạc mùa đông')
    expect(html).toContain('/su-kien/12')
    expect(html).toContain('1.000.000 ₫')
    expect(html).toContain('450.000 ₫')
    expect(html).toContain('1.450.000 ₫')
    expect(html).toContain('Huỷ đơn')
  })

  it('đồng hồ giảm dần theo thời gian hiện tại', () => {
    expect(render({}, NOW + 60 * 1000)).toContain('08:05')
    expect(render({}, NOW + 9 * 60 * 1000 + 4000)).toContain('00:01')
  })

  it('hết giờ mà máy chủ chưa đổi trạng thái: coi như hết hạn, ẩn đồng hồ và nút thao tác', () => {
    const html = render({}, NOW + 10 * 60 * 1000)

    expect(html).toContain('Hết hạn')
    expect(html).toContain('Đã hết thời gian giữ vé')
    expect(html).not.toContain('role="timer"')
    expect(html).not.toContain('Huỷ đơn')
  })

  it.each([
    ['EXPIRED', 'Đã hết thời gian giữ vé'],
    ['CANCELLED', 'Đơn đã bị huỷ'],
    ['PAID', 'Thanh toán thành công'],
    ['LATE_PAYMENT', 'Thanh toán đến sau khi đơn hết hạn'],
  ])('đơn %s có lời giải thích riêng và không còn nút thao tác', (status, text) => {
    const html = render({ status, paidAt: status === 'PAID' ? new Date(NOW).toISOString() : null })

    expect(html).toContain(text)
    expect(html).not.toContain('role="timer"')
    expect(html).not.toContain('Huỷ đơn')
  })
})

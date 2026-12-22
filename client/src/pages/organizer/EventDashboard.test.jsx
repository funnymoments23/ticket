import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { formatDateTime } from '../../utils/datetime.js'
import { EventOrders, EventStats } from './EventDashboard.jsx'

const stats = {
  eventId: 3,
  totals: { sold: 5, revenue: 1_800_000, checkedIn: 2 },
  ticketTypes: [
    { id: 1, name: 'VIP', price: 500_000, quantityTotal: 20, sold: 3, revenue: 1_500_000, checkedIn: 1 },
    { id: 2, name: 'Thường', price: 150_000, quantityTotal: 100, sold: 2, revenue: 300_000, checkedIn: 1 },
  ],
}

const buyer = { id: 5, fullName: 'Nguyễn Văn A', email: 'a@example.com' }

const orders = [
  {
    id: 9,
    code: 'ORDPAID',
    status: 'PAID',
    totalAmount: 1_000_000,
    expiresAt: '2026-12-20T04:00:00.000Z',
    paidAt: '2026-12-20T03:02:00.000Z',
    createdAt: '2026-12-20T03:00:00.000Z',
    buyer,
    items: [{ ticketTypeId: 1, name: 'VIP', quantity: 2, unitPrice: 500_000 }],
  },
  {
    id: 8,
    code: 'ORDCANCEL',
    status: 'CANCELLED',
    totalAmount: 150_000,
    expiresAt: '2026-12-20T04:00:00.000Z',
    paidAt: null,
    createdAt: '2026-12-20T02:00:00.000Z',
    buyer: { id: 6, fullName: 'Trần Thị B', email: 'b@example.com' },
    items: [{ ticketTypeId: 2, name: 'Thường', quantity: 1, unitPrice: 150_000 }],
  },
]

describe('EventStats', () => {
  it('hiện tổng vé bán, doanh thu, check-in và bảng theo từng hạng vé', () => {
    const html = renderToString(<EventStats stats={stats} />)

    expect(html).toContain('Vé đã bán')
    expect(html).toContain('Doanh thu')
    expect(html).toContain('Đã check-in')
    expect(html).toContain('1.800.000 ₫')
    expect(html).toContain('Tổng cộng')
    expect(html).toContain('VIP')
    expect(html).toContain('Thường')
    expect(html).toContain('500.000 ₫')
    expect(html).toContain('1.500.000 ₫')
    expect(html).toContain('300.000 ₫')
  })

  it('sự kiện chưa có hạng vé vẫn hiện số 0 và thông báo rỗng', () => {
    const html = renderToString(
      <EventStats stats={{ eventId: 3, totals: { sold: 0, revenue: 0, checkedIn: 0 }, ticketTypes: [] }} />,
    )

    expect(html).toContain('Sự kiện chưa có hạng vé.')
  })
})

describe('EventOrders', () => {
  const NOW = Date.parse('2026-12-20T03:30:00.000Z')

  it('hiện người mua, hạng vé, số vé, tổng tiền và trạng thái từng đơn', () => {
    const html = renderToString(<EventOrders orders={orders} now={NOW} />)

    expect(html).toContain('ORDPAID')
    expect(html).toContain('Nguyễn Văn A')
    expect(html).toContain('a@example.com')
    expect(html).toContain(formatDateTime(orders[0].createdAt))
    expect(html).toContain('VIP ×2')
    expect(html).toContain('1.000.000 ₫')
    expect(html).toContain('Đã thanh toán')
    expect(html).toContain('ORDCANCEL')
    expect(html).toContain('Trần Thị B')
    expect(html).toContain('Thường ×1')
    expect(html).toContain('Đã huỷ')
  })

  it('đơn giữ chỗ quá hạn được hiện là hết hạn dù máy chủ chưa quét', () => {
    const pending = {
      ...orders[0],
      id: 7,
      status: 'PENDING',
      paidAt: null,
      expiresAt: '2026-12-20T03:10:00.000Z',
    }

    expect(renderToString(<EventOrders orders={[pending]} now={Date.parse('2026-12-20T03:05:00.000Z')} />)).toContain(
      'Đang giữ chỗ',
    )
    expect(renderToString(<EventOrders orders={[pending]} now={Date.parse('2026-12-20T03:20:00.000Z')} />)).toContain(
      'Hết hạn',
    )
  })

  it('sự kiện chưa có đơn hiện thông báo rỗng', () => {
    const html = renderToString(<EventOrders orders={[]} now={NOW} />)

    expect(html).toContain('Sự kiện chưa có đơn nào.')
  })
})

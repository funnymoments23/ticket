import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntApp } from 'antd'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import TicketTypeEditor from './TicketTypeEditor.jsx'

// Dựng thành HTML tĩnh (không cần trình duyệt) để kiểm tra nút nào hiện ở trạng thái nào.
function render(event) {
  return renderToString(
    <QueryClientProvider client={new QueryClient()}>
      <AntApp>
        <TicketTypeEditor event={event} />
      </AntApp>
    </QueryClientProvider>,
  )
}

const ticketTypes = [
  { id: 1, eventId: 7, name: 'Thường', price: 150000, quantityTotal: 100, available: 80, saleStartAt: null, saleEndAt: null },
  {
    id: 2,
    eventId: 7,
    name: 'VIP',
    price: 1250000,
    quantityTotal: 20,
    available: 20,
    saleStartAt: '2027-01-01T02:00:00.000Z',
    saleEndAt: null,
  },
]

function event(status, types = ticketTypes) {
  return { id: 7, status, ticketTypes: types }
}

describe('TicketTypeEditor', () => {
  it('hiện tên, giá đã định dạng và số vé của từng hạng', () => {
    const html = render(event('DRAFT'))

    expect(html).toContain('Thường')
    expect(html).toContain('150.000 ₫')
    expect(html).toContain('1.250.000 ₫')
    expect(html).toContain('Từ khi được duyệt đến khi sự kiện bắt đầu')
    expect(html).toMatch(/Từ \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} đến khi sự kiện bắt đầu/)
  })

  it('bản nháp: có nút thêm, sửa và xoá', () => {
    const html = render(event('DRAFT'))

    expect(html).toContain('Thêm hạng vé')
    expect(html).toContain('Sửa')
    expect(html).toContain('Xoá')
  })

  it('bản nháp chưa có hạng vé: nhắc cần ít nhất một hạng vé và có nút thêm', () => {
    const html = render(event('DRAFT', []))

    expect(html).toContain('cần ít nhất một hạng vé')
    expect(html).toContain('Thêm hạng vé')
  })

  it('đang chờ duyệt: chỉ xem, không có nút nào', () => {
    const html = render(event('PENDING_REVIEW'))

    expect(html).toContain('VIP')
    expect(html).not.toContain('Thêm hạng vé')
    expect(html).not.toContain('Sửa')
    expect(html).not.toContain('Xoá')
  })

  it('đã duyệt: còn nút sửa để tăng số lượng, không thêm và không xoá', () => {
    const html = render(event('APPROVED'))

    expect(html).toContain('Sửa')
    expect(html).not.toContain('Thêm hạng vé')
    expect(html).not.toContain('Xoá')
    expect(html).toContain('chỉ còn tăng được số lượng vé')
  })

  it('sự kiện chưa tải kèm hạng vé vẫn dựng được', () => {
    expect(() => render({ id: 7, status: 'DRAFT' })).not.toThrow()
  })
})

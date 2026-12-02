import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import EventInfo from './EventInfo.jsx'

const event = {
  id: 12,
  title: 'Đêm nhạc mùa đông',
  description: 'Dòng một\nDòng hai <img src=x onerror=alert(1)>',
  venue: 'Nhà hát Lớn, Hà Nội',
  bannerUrl: null,
  startAt: '2027-01-20T12:00:00.000Z',
  endAt: '2027-01-20T15:00:00.000Z',
  organizerName: 'Công ty Sự Kiện',
  ticketTypes: [
    { id: 1, name: 'Thường', price: 150000, available: 40, saleOpensAt: null, saleClosesAt: '2027-01-20T12:00:00.000Z', saleState: 'ON_SALE' },
    { id: 2, name: 'VIP', price: 500000, available: 0, saleOpensAt: null, saleClosesAt: '2027-01-20T12:00:00.000Z', saleState: 'SOLD_OUT' },
  ],
}

describe('EventInfo', () => {
  it('hiện thông tin sự kiện và tình trạng từng hạng vé', () => {
    const html = renderToString(<EventInfo event={event} />)

    expect(html).toContain('Đêm nhạc mùa đông')
    expect(html).toContain('Nhà hát Lớn, Hà Nội')
    expect(html).toContain('Công ty Sự Kiện')
    expect(html).toContain('150.000 ₫')
    expect(html).toContain('Còn 40 vé')
    expect(html).toContain('Hết vé')
  })

  it('mô tả được hiện dưới dạng văn bản, không chạy được mã HTML', () => {
    const html = renderToString(<EventInfo event={event} />)

    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it('sự kiện không có hạng vé vẫn dựng được', () => {
    const html = renderToString(<EventInfo event={{ ...event, ticketTypes: [] }} />)

    expect(html).toContain('Sự kiện chưa có hạng vé nào.')
  })
})

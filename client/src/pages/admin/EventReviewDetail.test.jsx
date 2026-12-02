import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import EventReviewDetail from './EventReviewDetail.jsx'

const event = {
  id: 3,
  title: 'Đêm nhạc mùa đông',
  description: 'Dòng một\nDòng hai <script>alert(1)</script>',
  venue: 'Nhà hát Lớn, Hà Nội',
  bannerUrl: '/uploads/banners/0123456789abcdef0123456789abcdef.png',
  startAt: '2027-01-20T12:00:00.000Z',
  endAt: '2027-01-20T15:00:00.000Z',
  status: 'PENDING_REVIEW',
  rejectReason: null,
  reviewedAt: null,
  organizer: { id: 2, fullName: 'Ban Tổ Chức', organizationName: 'Công ty Sự Kiện', email: 'btc@example.com' },
  ticketTypes: [
    { id: 1, name: 'Thường', price: 150000, quantityTotal: 100 },
    { id: 2, name: 'VIP', price: 500000, quantityTotal: 20 },
  ],
}

describe('EventReviewDetail', () => {
  it('hiện đủ thông tin admin cần để quyết định', () => {
    const html = renderToString(<EventReviewDetail event={event} />)

    expect(html).toContain('Nhà hát Lớn, Hà Nội')
    expect(html).toContain('Công ty Sự Kiện')
    expect(html).toContain('btc@example.com')
    expect(html).toContain('Chờ duyệt')
    expect(html).toContain('150.000 ₫')
    expect(html).toContain('VIP')
    expect(html).toContain(event.bannerUrl)
  })

  it('mô tả được hiện dưới dạng văn bản, không chạy được mã HTML', () => {
    const html = renderToString(<EventReviewDetail event={event} />)

    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('sự kiện bị từ chối hiện lý do và thời điểm xử lý', () => {
    const html = renderToString(
      <EventReviewDetail
        event={{ ...event, status: 'REJECTED', rejectReason: 'Ảnh bìa không phù hợp', reviewedAt: '2026-12-05T03:00:00.000Z' }}
      />,
    )

    expect(html).toContain('Ảnh bìa không phù hợp')
    expect(html).toContain('Xử lý lúc')
  })

  it('không có ảnh bìa và nhà tổ chức không có tên tổ chức vẫn dựng được', () => {
    const html = renderToString(
      <EventReviewDetail
        event={{ ...event, bannerUrl: null, organizer: { ...event.organizer, organizationName: null } }}
      />,
    )

    expect(html).toContain('Sự kiện không có ảnh bìa.')
    expect(html).toContain('Ban Tổ Chức')
  })
})

import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import EventCard from './EventCard.jsx'

const event = {
  id: 12,
  title: 'Đêm nhạc mùa đông',
  venue: 'Nhà hát Lớn, Hà Nội',
  bannerUrl: '/uploads/banners/0123456789abcdef0123456789abcdef.png',
  startAt: '2027-01-20T12:00:00.000Z',
  endAt: '2027-01-20T15:00:00.000Z',
  organizerName: 'Công ty Sự Kiện',
  minPrice: 150000,
}

function render(overrides = {}) {
  return renderToString(
    <MemoryRouter>
      <EventCard event={{ ...event, ...overrides }} />
    </MemoryRouter>,
  )
}

describe('EventCard', () => {
  it('hiện tên, địa điểm, giá thấp nhất và dẫn tới trang chi tiết', () => {
    const html = render()

    expect(html).toContain('Đêm nhạc mùa đông')
    expect(html).toContain('Nhà hát Lớn, Hà Nội')
    expect(html).toContain('Từ 150.000 ₫')
    expect(html).toContain('href="/su-kien/12"')
    expect(html).toContain(event.bannerUrl)
  })

  it('không có ảnh bìa thì hiện khối thay thế có mô tả cho trình đọc màn hình', () => {
    const html = render({ bannerUrl: null })

    expect(html).not.toContain('<img')
    expect(html).toContain('aria-label="Ảnh bìa của Đêm nhạc mùa đông"')
  })

  it('sự kiện chưa có hạng vé không hiện giá sai', () => {
    expect(render({ minPrice: null })).toContain('Chưa có giá vé')
  })
})

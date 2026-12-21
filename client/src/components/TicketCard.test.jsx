import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import TicketCard from './TicketCard.jsx'

const ticket = {
  id: 1,
  code: '0123456789abcdef0123456789abcdef',
  checkedInAt: null,
  event: {
    id: 12,
    title: 'Đêm nhạc mùa đông',
    venue: 'Nhà hát Lớn, Hà Nội',
    startAt: '2027-01-20T12:00:00.000Z',
    endAt: '2027-01-20T15:00:00.000Z',
  },
  ticketType: { id: 1, name: 'VIP' },
  order: { id: 5, code: 'A1B2C3D4E5F60718' },
}

function render(overrides = {}) {
  return renderToString(
    <MemoryRouter>
      <TicketCard ticket={{ ...ticket, ...overrides }} />
    </MemoryRouter>,
  )
}

function qrSvg(html) {
  return html.match(/<svg[\s\S]*?<\/svg>/)?.[0]
}

describe('TicketCard', () => {
  it('hiện mã QR, tên sự kiện, hạng vé và thông tin vé', () => {
    const html = render()

    expect(html).toContain(`Mã QR vé ${ticket.code}`)
    expect(qrSvg(html)).toBeTruthy()
    expect(html).toContain('Đêm nhạc mùa đông')
    expect(html).toContain('/su-kien/12')
    expect(html).toContain('Hạng vé: VIP')
    expect(html).toContain('Nhà hát Lớn, Hà Nội')
    expect(html).toContain('20/01/2027')
    expect(html).toContain(ticket.code)
    expect(html).toContain('/don-hang/5')
  })

  it('mỗi mã vé cho ra một mã QR khác nhau', () => {
    const first = qrSvg(render({ code: 'a'.repeat(32) }))
    const second = qrSvg(render({ code: 'b'.repeat(32) }))

    expect(first).toBeTruthy()
    expect(second).toBeTruthy()
    expect(first).not.toBe(second)
  })

  it('vé đã check-in hiện thời điểm check-in', () => {
    expect(render()).not.toContain('Đã check-in')
    expect(render({ checkedInAt: '2026-12-20T03:00:00.000Z' })).toContain('Đã check-in lúc')
  })
})

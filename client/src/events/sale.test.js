import { describe, expect, it } from 'vitest'
import { applyAvailability, saleStateInfo } from './sale.js'

function ticketType(overrides) {
  return { available: 100, saleOpensAt: null, saleClosesAt: '2027-01-20T12:00:00.000Z', saleState: 'ON_SALE', ...overrides }
}

describe('saleStateInfo', () => {
  it('đang bán và còn nhiều vé: hiện số vé còn lại', () => {
    expect(saleStateInfo(ticketType({ available: 1200 }))).toEqual({ text: 'Còn 1.200 vé', color: 'green', canBuy: true })
  })

  it('còn từ 10 vé trở xuống: nhấn mạnh sắp hết', () => {
    expect(saleStateInfo(ticketType({ available: 10 }))).toEqual({ text: 'Chỉ còn 10 vé', color: 'orange', canBuy: true })
    expect(saleStateInfo(ticketType({ available: 1 })).text).toBe('Chỉ còn 1 vé')
  })

  it('hết vé', () => {
    expect(saleStateInfo(ticketType({ available: 0, saleState: 'SOLD_OUT' }))).toEqual({
      text: 'Hết vé',
      color: 'red',
      canBuy: false,
    })
  })

  it('chưa mở bán: hiện thời điểm mở bán', () => {
    const info = saleStateInfo(ticketType({ saleState: 'NOT_STARTED', saleOpensAt: '2027-01-12T03:00:00.000Z' }))

    expect(info.text).toMatch(/^Mở bán lúc \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/)
    expect(info.canBuy).toBe(false)
  })

  it('đã đóng bán', () => {
    expect(saleStateInfo(ticketType({ saleState: 'ENDED' }))).toEqual({
      text: 'Đã đóng bán',
      color: 'default',
      canBuy: false,
    })
  })

  it('tình trạng lạ từ máy chủ được coi là không mua được', () => {
    expect(saleStateInfo(ticketType({ saleState: 'MOI_THEM' })).canBuy).toBe(false)
  })
})

describe('applyAvailability', () => {
  const event = {
    id: 12,
    ticketTypes: [
      ticketType({ id: 1, available: 40 }),
      ticketType({ id: 2, available: 0, saleState: 'SOLD_OUT' }),
      ticketType({ id: 3, available: 0, saleState: 'NOT_STARTED' }),
      ticketType({ id: 4, available: 5, saleState: 'ENDED' }),
    ],
  }

  it('còn vé thành hết vé', () => {
    const next = applyAvailability(event, { ticketTypeId: 1, available: 0 })

    expect(next.ticketTypes[0]).toMatchObject({ available: 0, saleState: 'SOLD_OUT' })
    expect(next.ticketTypes[1]).toBe(event.ticketTypes[1])
    expect(event.ticketTypes[0].available).toBe(40)
  })

  it('hết vé thành còn vé:', () => {
    const next = applyAvailability(event, { ticketTypeId: 2, available: 3 })

    expect(next.ticketTypes[1]).toMatchObject({ available: 3, saleState: 'ON_SALE' })
  })

  it('giữ nguyên chưa mở bán hoặc đã đóng bán:', () => {
    const next = applyAvailability(event, { ticketTypeId: 3, available: 10 })
    const ended = applyAvailability(event, { ticketTypeId: 4, available: 6 })

    expect(next.ticketTypes[2]).toMatchObject({ available: 10, saleState: 'NOT_STARTED' })
    expect(ended.ticketTypes[3]).toMatchObject({ available: 6, saleState: 'ENDED' })
  })

  it('bỏ qua hạng vé lạ, số vé không đổi hoặc không hợp lệ:', () => {
    expect(applyAvailability(event, { ticketTypeId: 99, available: 1 })).toBe(event)
    expect(applyAvailability(event, { ticketTypeId: 1, available: 40 })).toBe(event)
    expect(applyAvailability(event, { ticketTypeId: 1, available: -1 })).toBe(event)
    expect(applyAvailability(event, { ticketTypeId: 1, available: '10' })).toBe(event)
    expect(applyAvailability(null, { ticketTypeId: 1, available: 10 })).toBeNull()
  })
})

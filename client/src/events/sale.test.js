import { describe, expect, it } from 'vitest'
import { saleStateInfo } from './sale.js'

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

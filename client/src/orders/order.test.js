import { describe, expect, it } from 'vitest'
import {
  activeHold,
  clampSelection,
  effectiveStatus,
  formatCountdown,
  holdErrorInfo,
  maxQuantity,
  orderStatus,
  remainingMs,
  selectionAmount,
  selectionCount,
  selectionItems,
  ticketCount,
} from './order.js'

const NOW = Date.parse('2026-12-10T03:00:00.000Z')

function order(overrides = {}) {
  return {
    id: 1,
    status: 'PENDING',
    expiresAt: new Date(NOW + 5 * 60 * 1000).toISOString(),
    event: { id: 7 },
    items: [
      { ticketTypeId: 1, quantity: 2 },
      { ticketTypeId: 2, quantity: 3 },
    ],
    ...overrides,
  }
}

function ticketType(id, overrides = {}) {
  return { id, name: `Hạng ${id}`, price: 100_000, available: 50, saleState: 'ON_SALE', ...overrides }
}

describe('trạng thái đơn', () => {
  it('có nhãn tiếng Việt cho mọi trạng thái, trạng thái lạ thì hiện nguyên văn', () => {
    expect(orderStatus('PENDING').label).toBe('Đang giữ chỗ')
    expect(orderStatus('PAID').label).toBe('Đã thanh toán')
    expect(orderStatus('EXPIRED').label).toBe('Hết hạn')
    expect(orderStatus('CANCELLED').label).toBe('Đã huỷ')
    expect(orderStatus('LATE_PAYMENT').label).toContain('Thanh toán trễ')
    expect(orderStatus('MOI_THEM')).toEqual({ label: 'MOI_THEM', color: 'default' })
  })

  it('đơn PENDING quá hạn được coi là hết hạn dù máy chủ chưa kịp quét', () => {
    expect(effectiveStatus(order(), NOW)).toBe('PENDING')
    expect(effectiveStatus(order({ expiresAt: new Date(NOW).toISOString() }), NOW)).toBe('EXPIRED')
    expect(effectiveStatus(order({ expiresAt: new Date(NOW - 1).toISOString() }), NOW)).toBe('EXPIRED')
  })

  it('đơn đã thanh toán hoặc đã huỷ giữ nguyên trạng thái dù đã qua expiresAt', () => {
    const past = new Date(NOW - 60_000).toISOString()
    expect(effectiveStatus(order({ status: 'PAID', expiresAt: past }), NOW)).toBe('PAID')
    expect(effectiveStatus(order({ status: 'CANCELLED', expiresAt: past }), NOW)).toBe('CANCELLED')
  })

  it('đếm tổng số vé của đơn', () => {
    expect(ticketCount(order())).toBe(5)
  })
})

describe('đồng hồ đếm ngược', () => {
  it('tính thời gian còn lại theo expiresAt và không bao giờ âm', () => {
    expect(remainingMs(order(), NOW)).toBe(5 * 60 * 1000)
    expect(remainingMs(order(), NOW + 6 * 60 * 1000)).toBe(0)
  })

  it('hiện dạng phút:giây', () => {
    expect(formatCountdown(10 * 60 * 1000)).toBe('10:00')
    expect(formatCountdown(9 * 60 * 1000 + 5000)).toBe('09:05')
    expect(formatCountdown(59_000)).toBe('00:59')
    expect(formatCountdown(0)).toBe('00:00')
    expect(formatCountdown(-500)).toBe('00:00')
  })

  it('làm tròn lên: còn nửa giây vẫn hiện 00:01, chỉ về 00:00 khi hết hẳn', () => {
    expect(formatCountdown(500)).toBe('00:01')
    expect(formatCountdown(1)).toBe('00:01')
  })
})

describe('activeHold', () => {
  it('tìm đơn đang giữ chỗ còn hạn của đúng sự kiện', () => {
    const orders = [
      order({ id: 1, event: { id: 8 } }),
      order({ id: 2, status: 'CANCELLED' }),
      order({ id: 3, expiresAt: new Date(NOW - 1000).toISOString() }),
      order({ id: 4 }),
    ]

    expect(activeHold(orders, 7, NOW).id).toBe(4)
    expect(activeHold(orders, 9, NOW)).toBeNull()
    expect(activeHold([], 7, NOW)).toBeNull()
  })
})

describe('giỏ chọn vé', () => {
  const types = [ticketType(1, { price: 500_000, available: 3 }), ticketType(2, { price: 150_000 })]

  it('giữ nguyên lựa chọn hợp lệ và bỏ số lượng 0', () => {
    expect(clampSelection(types, { 1: 2, 2: 0 })).toEqual({ 1: 2 })
  })

  it('không vượt số vé còn lại của hạng vé', () => {
    expect(clampSelection(types, { 1: 5 })).toEqual({ 1: 3 })
  })

  it('không vượt 10 vé cả đơn', () => {
    expect(clampSelection(types, { 1: 3, 2: 9 })).toEqual({ 1: 3, 2: 7 })
    expect(clampSelection(types, { 2: 25 })).toEqual({ 2: 10 })
  })

  it('bỏ hạng vé đã hết hoặc không còn bán sau khi số liệu được tải lại', () => {
    const refreshed = [
      ticketType(1, { available: 0, saleState: 'SOLD_OUT' }),
      ticketType(2, { saleState: 'ENDED' }),
      ticketType(3, { saleState: 'NOT_STARTED' }),
    ]

    expect(clampSelection(refreshed, { 1: 2, 2: 1, 3: 1 })).toEqual({})
  })

  it('bỏ qua giá trị rác và hạng vé không tồn tại', () => {
    expect(clampSelection(types, { 1: null, 2: 'abc', 99: 4 })).toEqual({})
    expect(clampSelection(types, { 1: -2, 2: 2.9 })).toEqual({ 2: 2 })
  })

  it('số tối đa của một hạng vé tính cả các hạng vé khác đang chọn', () => {
    expect(maxQuantity(types[1], {})).toBe(10)
    expect(maxQuantity(types[1], { 1: 3 })).toBe(7)
    expect(maxQuantity(types[1], { 1: 3, 2: 7 })).toBe(7)
    expect(maxQuantity(types[0], { 2: 9 })).toBe(1)
    expect(maxQuantity(types[0], {})).toBe(3)
    expect(maxQuantity(ticketType(4, { saleState: 'SOLD_OUT', available: 0 }), {})).toBe(0)
  })

  it('tính tổng số vé, tổng tiền và danh sách gửi lên máy chủ', () => {
    const selection = { 1: 2, 2: 3 }

    expect(selectionCount(selection)).toBe(5)
    expect(selectionAmount(types, selection)).toBe(2 * 500_000 + 3 * 150_000)
    expect(selectionItems(selection)).toEqual([
      { ticketTypeId: 1, quantity: 2 },
      { ticketTypeId: 2, quantity: 3 },
    ])
    expect(selectionCount({})).toBe(0)
    expect(selectionAmount(types, {})).toBe(0)
  })
})

describe('holdErrorInfo', () => {
  it('hết vé có thông báo riêng, nêu rõ hạng vé và việc cần làm', () => {
    const info = holdErrorInfo({ code: 'SOLD_OUT', message: 'Hạng vé "VIP" không còn đủ số lượng.' })

    expect(info.type).toBe('warning')
    expect(info.title).toBe('Không còn đủ vé')
    expect(info.description).toContain('Hạng vé "VIP" không còn đủ số lượng.')
    expect(info.description).toContain('chọn lại')
  })

  it('đã có đơn giữ chỗ thì hướng người dùng về đơn đó', () => {
    expect(holdErrorInfo({ code: 'HOLD_EXISTS', message: 'x' }).title).toContain('đang có một đơn giữ chỗ')
  })

  it('lỗi khác dùng lời nhắn của máy chủ', () => {
    expect(holdErrorInfo({ code: 'INVALID_STATE', message: 'Hạng vé "VIP" đã ngừng bán.' }).description).toBe(
      'Hạng vé "VIP" đã ngừng bán.',
    )
    expect(holdErrorInfo({ code: 'NETWORK_ERROR', message: 'Không kết nối được tới máy chủ.' })).toEqual({
      type: 'error',
      title: 'Chưa giữ được vé',
      description: 'Không kết nối được tới máy chủ.',
    })
  })
})

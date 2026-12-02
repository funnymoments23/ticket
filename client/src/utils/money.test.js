import { describe, expect, it } from 'vitest'
import { formatVnd, groupThousands, parseDigits } from './money.js'

describe('formatVnd', () => {
  it('ngăn cách hàng nghìn bằng dấu chấm và thêm ký hiệu đồng', () => {
    expect(formatVnd(150000)).toBe('150.000 ₫')
    expect(formatVnd(1250000)).toBe('1.250.000 ₫')
    expect(formatVnd(0)).toBe('0 ₫')
  })
})

describe('groupThousands', () => {
  it('ngăn cách hàng nghìn khi đang gõ', () => {
    expect(groupThousands(1500000)).toBe('1.500.000')
    expect(groupThousands('999')).toBe('999')
  })

  it('ô trống vẫn là ô trống', () => {
    expect(groupThousands(undefined)).toBe('')
    expect(groupThousands('')).toBe('')
  })
})

describe('parseDigits', () => {
  it('bỏ dấu chấm và ký tự lạ, chỉ giữ chữ số', () => {
    expect(parseDigits('1.500.000')).toBe('1500000')
    expect(parseDigits('150,000đ')).toBe('150000')
  })
})

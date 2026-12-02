import { describe, expect, it } from 'vitest'
import { canEditBanner, editableFields, eventStatus, ticketTypeRules } from './status.js'

describe('eventStatus', () => {
  it.each(['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED'])('có nhãn tiếng Việt cho %s', (status) => {
    expect(eventStatus(status).label).toEqual(expect.any(String))
    expect(eventStatus(status).label).not.toBe(status)
  })

  it('trạng thái lạ vẫn hiển thị được thay vì làm hỏng trang', () => {
    expect(eventStatus('MOI_THEM')).toEqual({ label: 'MOI_THEM', color: 'default' })
  })
})

describe('editableFields', () => {
  const all = ['title', 'description', 'venue', 'startAt', 'endAt']

  it('bản nháp và bị từ chối sửa được mọi trường', () => {
    expect(editableFields('DRAFT')).toEqual(all)
    expect(editableFields('REJECTED')).toEqual(all)
  })

  it('đang chờ duyệt thì không sửa được gì', () => {
    expect(editableFields('PENDING_REVIEW')).toEqual([])
  })

  it('đã duyệt chỉ sửa được mô tả', () => {
    expect(editableFields('APPROVED')).toEqual(['description'])
  })

  it('sự kiện chưa tạo (chưa có trạng thái) sửa được mọi trường', () => {
    expect(editableFields(undefined)).toEqual(all)
  })
})

describe('canEditBanner', () => {
  it('chỉ khoá ảnh bìa khi đang chờ duyệt', () => {
    expect(canEditBanner('DRAFT')).toBe(true)
    expect(canEditBanner('REJECTED')).toBe(true)
    expect(canEditBanner('APPROVED')).toBe(true)
    expect(canEditBanner('PENDING_REVIEW')).toBe(false)
  })
})

describe('ticketTypeRules', () => {
  it('bản nháp và bị từ chối: thêm, sửa mọi trường, xoá đều được', () => {
    for (const status of ['DRAFT', 'REJECTED']) {
      const rules = ticketTypeRules(status)
      expect(rules.canAdd).toBe(true)
      expect(rules.canDelete).toBe(true)
      expect(rules.editable).toEqual(['name', 'price', 'quantityTotal', 'saleStartAt', 'saleEndAt'])
    }
  })

  it('đang chờ duyệt: không làm được gì', () => {
    expect(ticketTypeRules('PENDING_REVIEW')).toEqual({ canAdd: false, canDelete: false, editable: [] })
  })

  it('đã duyệt: chỉ sửa được số lượng', () => {
    expect(ticketTypeRules('APPROVED')).toEqual({ canAdd: false, canDelete: false, editable: ['quantityTotal'] })
  })
})

import { describe, expect, it } from 'vitest'
import { canEditBanner, canSubmit, editableFields, eventStatus, submitBlocker, ticketTypeRules } from './status.js'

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

describe('canSubmit', () => {
  it('chỉ bản nháp và sự kiện bị từ chối gửi duyệt được', () => {
    expect(canSubmit('DRAFT')).toBe(true)
    expect(canSubmit('REJECTED')).toBe(true)
    expect(canSubmit('PENDING_REVIEW')).toBe(false)
    expect(canSubmit('APPROVED')).toBe(false)
  })
})

describe('submitBlocker', () => {
  const now = new Date('2026-12-01T00:00:00Z')
  const ready = { startAt: '2026-12-24T12:00:00Z', ticketTypes: [{ id: 1 }] }

  it('sẵn sàng thì không có gì chặn', () => {
    expect(submitBlocker(ready, now)).toBeNull()
  })

  it('chưa có hạng vé thì bị chặn', () => {
    expect(submitBlocker({ ...ready, ticketTypes: [] }, now)).toMatch(/hạng vé/)
    expect(submitBlocker({ ...ready, ticketTypes: undefined }, now)).toMatch(/hạng vé/)
  })

  it('đã qua thời gian bắt đầu thì bị chặn', () => {
    expect(submitBlocker({ ...ready, startAt: '2026-11-30T00:00:00Z' }, now)).toMatch(/Thời gian bắt đầu/)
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

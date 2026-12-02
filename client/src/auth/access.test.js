import { describe, expect, it } from 'vitest'
import { checkAccess, homePathFor, navItemsFor, safeRedirectPath } from './access.js'

const buyer = { role: 'BUYER' }
const organizer = { role: 'ORGANIZER' }
const admin = { role: 'ADMIN' }

function paths(user) {
  return navItemsFor(user).map((item) => item.path)
}

describe('navItemsFor', () => {
  it('khách chỉ thấy danh sách sự kiện', () => {
    expect(paths(null)).toEqual(['/'])
  })

  it('người mua thấy đơn và vé của mình', () => {
    expect(paths(buyer)).toEqual(['/', '/don-hang', '/ve-cua-toi'])
  })

  it('nhà tổ chức thấy sự kiện của mình, không thấy mục của người mua hay admin', () => {
    expect(paths(organizer)).toEqual(['/', '/nha-to-chuc/su-kien'])
  })

  it('admin thấy trang duyệt sự kiện', () => {
    expect(paths(admin)).toEqual(['/', '/quan-tri/duyet-su-kien'])
  })
})

describe('homePathFor', () => {
  it('đưa mỗi vai trò về trang làm việc chính của mình', () => {
    expect(homePathFor(buyer)).toBe('/')
    expect(homePathFor(organizer)).toBe('/nha-to-chuc/su-kien')
    expect(homePathFor(admin)).toBe('/quan-tri/duyet-su-kien')
    expect(homePathFor(null)).toBe('/')
  })
})

describe('checkAccess', () => {
  it('chưa đăng nhập thì phải đăng nhập', () => {
    expect(checkAccess(null, ['BUYER'])).toBe('login')
  })

  it('sai vai trò thì bị từ chối', () => {
    expect(checkAccess(buyer, ['ADMIN'])).toBe('forbidden')
    expect(checkAccess(organizer, ['BUYER'])).toBe('forbidden')
  })

  it('đúng vai trò thì được vào', () => {
    expect(checkAccess(admin, ['ADMIN'])).toBe('ok')
    expect(checkAccess(organizer, ['ORGANIZER', 'ADMIN'])).toBe('ok')
  })
})

describe('safeRedirectPath', () => {
  it('giữ đường dẫn nội bộ', () => {
    expect(safeRedirectPath('/don-hang?trang=2')).toBe('/don-hang?trang=2')
  })

  it.each([undefined, null, '', 'https://ke-xau.example', '//ke-xau.example', '/\\ke-xau.example', 'don-hang'])(
    'bỏ qua giá trị không an toàn: %s',
    (value) => {
      expect(safeRedirectPath(value)).toBeNull()
    },
  )

  it('không quay lại trang đăng nhập hay đăng ký', () => {
    expect(safeRedirectPath('/dang-nhap')).toBeNull()
    expect(safeRedirectPath('/dang-ky')).toBeNull()
  })
})

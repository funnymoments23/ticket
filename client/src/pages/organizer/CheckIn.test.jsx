import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { formatDateTime } from '../../utils/datetime.js'
import { CheckInResult } from './CheckIn.jsx'

const code = '0123456789abcdef0123456789abcdef'
const checkedInAt = '2026-12-20T03:00:00.000Z'
const ticket = { id: 1, code, checkedInAt, ticketType: { id: 2, name: 'VIP' } }

describe('CheckInResult', () => {
  it('chưa có kết quả thì không hiện gì', () => {
    expect(renderToString(<CheckInResult result={null} />)).toBe('')
  })

  it('quét hợp lệ báo thành công kèm mã vé, hạng vé và thời điểm', () => {
    const html = renderToString(<CheckInResult result={{ kind: 'valid', code, ticket }} />)

    expect(html).toContain('Hợp lệ')
    expect(html).toContain('đã check-in')
    expect(html).toContain(code)
    expect(html).toContain('VIP')
    expect(html).toContain(formatDateTime(checkedInAt))
  })

  it('vé đã check-in báo kèm thời điểm check-in trước đó', () => {
    const html = renderToString(<CheckInResult result={{ kind: 'already', code, checkedInAt }} />)

    expect(html).toContain('Vé đã được check-in trước đó')
    expect(html).toContain(code)
    expect(html).toContain(formatDateTime(checkedInAt))
  })

  it('vé của sự kiện khác báo đúng loại lỗi', () => {
    const html = renderToString(
      <CheckInResult
        result={{ kind: 'wrong-event', code, message: 'Vé này không thuộc sự kiện đang check-in.' }}
      />,
    )

    expect(html).toContain('Vé không thuộc sự kiện này')
    expect(html).toContain('Vé này không thuộc sự kiện đang check-in.')
  })

  it('mã không tồn tại báo đúng loại lỗi', () => {
    const html = renderToString(
      <CheckInResult result={{ kind: 'not-found', code, message: 'Không tìm thấy vé với mã này.' }} />,
    )

    expect(html).toContain('Mã vé không tồn tại')
    expect(html).toContain('Không tìm thấy vé với mã này.')
  })

  it('mã nhập trống nhắc nhập lại', () => {
    const html = renderToString(<CheckInResult result={{ kind: 'empty' }} />)

    expect(html).toContain('Vui lòng nhập mã vé.')
  })

  it('lỗi khác hiện thông báo chung', () => {
    const html = renderToString(
      <CheckInResult result={{ kind: 'error', code, message: 'Không kết nối được tới máy chủ.' }} />,
    )

    expect(html).toContain('Không check-in được')
    expect(html).toContain('Không kết nối được tới máy chủ.')
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from './client.js'

function mockFetch(status, body) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    }),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => vi.unstubAllGlobals())

describe('api', () => {
  it('gọi đúng đường dẫn dưới /api và trả dữ liệu JSON', async () => {
    const fetchMock = mockFetch(200, { user: { id: 1 } })

    const data = await api('/auth/me')

    expect(data).toEqual({ user: { id: 1 } })
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/me', expect.objectContaining({ method: 'GET' }))
  })

  it('gửi body dạng JSON kèm Content-Type', async () => {
    const fetchMock = mockFetch(201, { ok: true })

    await api('/auth/login', { method: 'POST', body: { email: 'a@b.c' } })

    const [, options] = fetchMock.mock.calls[0]
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(options.body)).toEqual({ email: 'a@b.c' })
  })

  it('gửi FormData nguyên vẹn và không tự đặt Content-Type', async () => {
    const fetchMock = mockFetch(200, {})
    const form = new FormData()
    form.append('banner', new Blob(['x']), 'a.png')

    await api('/organizer/events/1/banner', { method: 'POST', body: form })

    const [, options] = fetchMock.mock.calls[0]
    expect(options.body).toBe(form)
    expect(options.headers).toEqual({})
  })

  it('luôn gửi kèm cookie phiên đăng nhập', async () => {
    const fetchMock = mockFetch(200, {})

    await api('/auth/me')

    expect(fetchMock.mock.calls[0][1].credentials).toBe('same-origin')
  })

  it('trả null khi máy chủ trả 204 không có nội dung', async () => {
    mockFetch(204)

    expect(await api('/auth/logout', { method: 'POST' })).toBeNull()
  })

  it('ném ApiError mang mã lỗi, thông báo và lỗi từng trường của máy chủ', async () => {
    mockFetch(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dữ liệu không hợp lệ.',
        details: [{ field: 'email', message: 'Email không hợp lệ.' }],
      },
    })

    const error = await api('/auth/register', { method: 'POST', body: {} }).catch((err) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Dữ liệu không hợp lệ.',
      details: [{ field: 'email', message: 'Email không hợp lệ.' }],
    })
  })

  it('giữ các trường bổ sung của lỗi, ví dụ thời điểm đã check-in', async () => {
    mockFetch(409, {
      error: {
        code: 'ALREADY_CHECKED_IN',
        message: 'Vé đã được check-in trước đó.',
        checkedInAt: '2026-12-20T03:00:00.000Z',
      },
    })

    const error = await api('/organizer/events/1/check-in', { method: 'POST', body: { code: 'abc' } }).catch(
      (err) => err,
    )

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 409,
      code: 'ALREADY_CHECKED_IN',
      checkedInAt: '2026-12-20T03:00:00.000Z',
      details: [],
    })
  })

  it('máy chủ trả lỗi không phải JSON vẫn cho ApiError với thông báo dễ hiểu', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>502</html>', { status: 502 })))

    const error = await api('/events').catch((err) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(502)
    expect(error.code).toBe('UNKNOWN_ERROR')
    expect(error.details).toEqual([])
  })

  it('mất mạng cho ApiError mã NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    const error = await api('/events').catch((err) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.code).toBe('NETWORK_ERROR')
    expect(error.status).toBe(0)
  })
})

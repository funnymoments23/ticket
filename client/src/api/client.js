// Mọi lời gọi tới máy chủ đi qua hàm `api` để lỗi luôn có cùng một hình dạng.
export class ApiError extends Error {
  constructor({ status, code, message, details = [], ...extra }) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
    // Giữ các trường bổ sung của lỗi, ví dụ checkedInAt khi vé đã check-in.
    Object.assign(this, extra)
  }
}

export async function api(path, { method = 'GET', body, signal } = {}) {
  const isFormData = body instanceof FormData
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      // Cookie phiên đăng nhập là httpOnly; trình duyệt tự gửi kèm khi cùng origin.
      credentials: 'same-origin',
      // FormData (tải file) phải để trình duyệt tự đặt Content-Type kèm boundary.
      headers: body === undefined || isFormData ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined || isFormData ? body : JSON.stringify(body),
      signal,
    })
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Không kết nối được tới máy chủ. Hãy kiểm tra mạng rồi thử lại.',
    })
  }

  if (response.status === 204) return null

  const data = await response.json().catch(() => null)
  if (response.ok) return data

  const error = data?.error
  const { code, message, details, ...extra } = error ?? {}
  throw new ApiError({
    status: response.status,
    code: code ?? 'UNKNOWN_ERROR',
    message: message ?? 'Đã có lỗi xảy ra, vui lòng thử lại.',
    details: details ?? [],
    ...extra,
  })
}

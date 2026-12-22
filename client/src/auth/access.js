// Quy tắc "vai trò nào thấy gì" của giao diện, tách riêng để kiểm thử được.
// Đây chỉ là điều hướng cho tiện dùng; quyền thật do máy chủ kiểm tra ở từng API.

export const paths = {
  home: '/',
  event: (id) => `/su-kien/${id}`,
  login: '/dang-nhap',
  register: '/dang-ky',
  myOrders: '/don-hang',
  order: (id) => `/don-hang/${id}`,
  myTickets: '/ve-cua-toi',
  organizerEvents: '/nha-to-chuc/su-kien',
  organizerEventNew: '/nha-to-chuc/su-kien/tao',
  organizerEvent: (id) => `/nha-to-chuc/su-kien/${id}`,
  organizerEventDashboard: (id) => `/nha-to-chuc/su-kien/${id}/tong-quan`,
  organizerEventCheckIn: (id) => `/nha-to-chuc/su-kien/${id}/check-in`,
  adminReview: '/quan-tri/duyet-su-kien',
}

const navByRole = {
  BUYER: [
    { path: paths.myOrders, label: 'Đơn của tôi' },
    { path: paths.myTickets, label: 'Vé của tôi' },
  ],
  ORGANIZER: [{ path: paths.organizerEvents, label: 'Sự kiện của tôi' }],
  ADMIN: [{ path: paths.adminReview, label: 'Duyệt sự kiện' }],
}

export function navItemsFor(user) {
  return [{ path: paths.home, label: 'Sự kiện' }, ...(navByRole[user?.role] ?? [])]
}

export function homePathFor(user) {
  if (user?.role === 'ORGANIZER') return paths.organizerEvents
  if (user?.role === 'ADMIN') return paths.adminReview
  return paths.home
}

// 'ok' | 'login' | 'forbidden'
export function checkAccess(user, allowedRoles) {
  if (!user) return 'login'
  return allowedRoles.includes(user.role) ? 'ok' : 'forbidden'
}

// Sau khi đăng nhập, chỉ quay lại một đường dẫn nằm trong chính ứng dụng này.
// Giá trị này có thể do người khác gài vào đường link nên không được tin.
export function safeRedirectPath(value) {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null
  const pathname = value.split(/[?#]/)[0]
  if (pathname === paths.login || pathname === paths.register) return null
  return value
}

import { api } from './client.js'

export async function fetchCurrentUser() {
  try {
    const { user } = await api('/auth/me')
    return user
  } catch (error) {
    // 401 nghĩa là chưa đăng nhập: đó là trạng thái bình thường, không phải lỗi.
    if (error.status === 401) return null
    throw error
  }
}

export async function login(credentials) {
  const { user } = await api('/auth/login', { method: 'POST', body: credentials })
  return user
}

export async function register(account) {
  const { user } = await api('/auth/register', { method: 'POST', body: account })
  return user
}

export function logout() {
  return api('/auth/logout', { method: 'POST' })
}

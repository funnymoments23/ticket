import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

// { user, isLoading, login, register, logout }
// `user` là null khi chưa đăng nhập.
export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth phải được dùng bên trong <AuthProvider>.')
  return value
}

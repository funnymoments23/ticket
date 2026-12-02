import { useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as authApi from '../api/auth.js'
import { AuthContext } from './auth-context.js'

const currentUserKey = ['auth', 'me']

export default function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const { data: user = null, isPending } = useQuery({
    queryKey: currentUserKey,
    queryFn: authApi.fetchCurrentUser,
    staleTime: Infinity,
    retry: false,
  })

  const value = useMemo(() => {
    function signedIn(nextUser) {
      queryClient.setQueryData(currentUserKey, nextUser)
      return nextUser
    }

    return {
      user,
      isLoading: isPending,
      login: async (credentials) => signedIn(await authApi.login(credentials)),
      register: async (account) => signedIn(await authApi.register(account)),
      logout: async () => {
        await authApi.logout()
        queryClient.setQueryData(currentUserKey, null)
        // Bỏ mọi dữ liệu đã tải của tài khoản cũ để người đăng nhập sau không nhìn thấy.
        queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'auth' })
      },
    }
  }, [user, isPending, queryClient])

  return <AuthContext value={value}>{children}</AuthContext>
}

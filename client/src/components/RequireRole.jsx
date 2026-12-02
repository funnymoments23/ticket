import { Button, Result } from 'antd'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { checkAccess, homePathFor, paths } from '../auth/access.js'
import { useAuth } from '../auth/auth-context.js'
import PageSpin from './PageSpin.jsx'

// Bọc các trang chỉ dành cho một số vai trò.
// Chưa đăng nhập thì chuyển sang trang đăng nhập và nhớ trang đang định vào;
// đã đăng nhập nhưng sai vai trò thì báo không có quyền.
export default function RequireRole({ roles }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  if (isLoading) return <PageSpin />

  const access = checkAccess(user, roles)

  if (access === 'login') {
    return <Navigate to={paths.login} replace state={{ from: location.pathname + location.search }} />
  }

  if (access === 'forbidden') {
    return (
      <Result
        status="403"
        title="Không có quyền truy cập"
        subTitle="Tài khoản của bạn không dùng được trang này."
        extra={
          <Button type="primary" onClick={() => navigate(homePathFor(user))}>
            Về trang của tôi
          </Button>
        }
      />
    )
  }

  return <Outlet />
}

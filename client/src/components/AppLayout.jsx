import { App, Button, Dropdown, Layout, Menu, Space, Tag, theme } from 'antd'
import { Link, Outlet, useLocation, useNavigate } from 'react-router'
import { navItemsFor, paths } from '../auth/access.js'
import { useAuth } from '../auth/auth-context.js'

const roleLabels = {
  BUYER: 'Người mua',
  ORGANIZER: 'Nhà tổ chức',
  ADMIN: 'Quản trị viên',
}

// Mục đang mở là mục có đường dẫn dài nhất khớp với địa chỉ hiện tại;
// riêng trang chủ "/" chỉ khớp khi đúng là trang chủ.
function activeNavKey(items, pathname) {
  const matches = items
    .map((item) => item.path)
    .filter((path) => (path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`)))
  return matches.sort((a, b) => b.length - a.length)[0]
}

export default function AppLayout() {
  const { user, isLoading, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { token } = theme.useToken()

  const navItems = navItemsFor(user)
  const activeKey = activeNavKey(navItems, pathname)

  async function handleLogout() {
    // Về trang chủ trước rồi mới đăng xuất: nếu đang đứng ở trang cần quyền,
    // lớp chặn RequireRole sẽ không kịp đẩy người dùng sang trang đăng nhập.
    navigate(paths.home)
    try {
      await logout()
    } catch (error) {
      message.error(error.message)
    }
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header
        className="app-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 24,
          paddingInline: 24,
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        <Link
          to={paths.home}
          className="app-brand"
          style={{ fontSize: 18, fontWeight: 600, color: token.colorText, whiteSpace: 'nowrap' }}
        >
          Vé Sự Kiện
        </Link>

        <Menu
          className="app-nav"
          mode="horizontal"
          selectedKeys={activeKey ? [activeKey] : []}
          items={navItems.map((item) => ({ key: item.path, label: <Link to={item.path}>{item.label}</Link> }))}
          style={{ flex: 1, minWidth: 0, borderBottom: 'none' }}
        />

        <div className="app-account">
          {isLoading ? null : user ? (
            <Dropdown
              trigger={['click']}
              menu={{ items: [{ key: 'logout', label: 'Đăng xuất', onClick: handleLogout }] }}
            >
              <Button type="text" className="app-account-button">
                <Space>
                  {user.fullName}
                  <Tag style={{ marginInlineEnd: 0 }}>{roleLabels[user.role]}</Tag>
                </Space>
              </Button>
            </Dropdown>
          ) : (
            <Space>
              <Button onClick={() => navigate(paths.login)}>Đăng nhập</Button>
              <Button type="primary" onClick={() => navigate(paths.register)}>
                Đăng ký
              </Button>
            </Space>
          )}
        </div>
      </Layout.Header>

      <Layout.Content
        className="app-content"
        style={{ width: '100%', maxWidth: 1200, margin: '0 auto', padding: 24 }}
      >
        <Outlet />
      </Layout.Content>
    </Layout>
  )
}

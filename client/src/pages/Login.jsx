import { useState } from 'react'
import { Alert, Button, Form, Input } from 'antd'
import { Link, Navigate, useLocation } from 'react-router'
import { homePathFor, paths, safeRedirectPath } from '../auth/access.js'
import { useAuth } from '../auth/auth-context.js'
import AuthCard from '../components/AuthCard.jsx'
import PageSpin from '../components/PageSpin.jsx'
import { applyServerErrors } from '../utils/form-errors.js'

export default function Login() {
  const { user, isLoading, login } = useAuth()
  const location = useLocation()
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState(null)

  if (isLoading) return <PageSpin />

  // Đã đăng nhập (kể cả vừa đăng nhập xong): quay lại trang định vào, hoặc về trang chính của vai trò.
  if (user) {
    return <Navigate to={safeRedirectPath(location.state?.from) ?? homePathFor(user)} replace />
  }

  async function handleSubmit(values) {
    setSubmitting(true)
    setFormError(null)
    try {
      await login(values)
    } catch (error) {
      if (!applyServerErrors(form, error)) setFormError(error.message)
      setSubmitting(false)
    }
  }

  return (
    <AuthCard
      title="Đăng nhập"
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link to={paths.register} state={location.state}>
            Đăng ký
          </Link>
        </>
      }
    >
      {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 16 }} />}

      <Form form={form} layout="vertical" requiredMark={false} onFinish={handleSubmit} disabled={submitting}>
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: 'Vui lòng nhập email.' },
            { type: 'email', message: 'Email không hợp lệ.' },
          ]}
        >
          <Input type="email" autoComplete="email" autoFocus />
        </Form.Item>

        <Form.Item name="password" label="Mật khẩu" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu.' }]}>
          <Input.Password autoComplete="current-password" />
        </Form.Item>

        <Form.Item>
          <Button type="primary" htmlType="submit" block loading={submitting}>
            Đăng nhập
          </Button>
        </Form.Item>
      </Form>
    </AuthCard>
  )
}

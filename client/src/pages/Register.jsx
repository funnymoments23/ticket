import { useState } from 'react'
import { Alert, Button, Form, Input, Radio } from 'antd'
import { Link, Navigate, useLocation } from 'react-router'
import { homePathFor, paths, safeRedirectPath } from '../auth/access.js'
import { useAuth } from '../auth/auth-context.js'
import AuthCard from '../components/AuthCard.jsx'
import PageSpin from '../components/PageSpin.jsx'
import { applyServerErrors } from '../utils/form-errors.js'

const roleOptions = [
  { value: 'BUYER', label: 'Mua vé' },
  { value: 'ORGANIZER', label: 'Tổ chức sự kiện' },
]

export default function Register() {
  const { user, isLoading, register } = useAuth()
  const location = useLocation()
  const [form] = Form.useForm()
  const role = Form.useWatch('role', form)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState(null)

  if (isLoading) return <PageSpin />

  if (user) {
    return <Navigate to={safeRedirectPath(location.state?.from) ?? homePathFor(user)} replace />
  }

  async function handleSubmit({ email, password, fullName, role, organizationName }) {
    setSubmitting(true)
    setFormError(null)
    try {
      // Chỉ gửi những trường máy chủ cần; ô nhập lại mật khẩu ở lại phía trình duyệt.
      await register({ email, password, fullName, role, organizationName })
    } catch (error) {
      if (!applyServerErrors(form, error)) setFormError(error.message)
      setSubmitting(false)
    }
  }

  return (
    <AuthCard
      title="Tạo tài khoản"
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link to={paths.login} state={location.state}>
            Đăng nhập
          </Link>
        </>
      }
    >
      {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 16 }} />}

      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        initialValues={{ role: 'BUYER' }}
        onFinish={handleSubmit}
        disabled={submitting}
      >
        <Form.Item name="role" label="Bạn dùng tài khoản để">
          <Radio.Group options={roleOptions} optionType="button" buttonStyle="solid" block />
        </Form.Item>

        <Form.Item
          name="fullName"
          label="Họ và tên"
          rules={[
            { required: true, whitespace: true, message: 'Vui lòng nhập họ tên.' },
            { max: 100, message: 'Họ tên tối đa 100 ký tự.' },
          ]}
        >
          <Input autoComplete="name" />
        </Form.Item>

        {role === 'ORGANIZER' && (
          <Form.Item
            name="organizationName"
            label="Tên tổ chức"
            extra="Tên này hiển thị cho người mua trên trang sự kiện."
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập tên tổ chức.' },
              { max: 150, message: 'Tên tổ chức tối đa 150 ký tự.' },
            ]}
          >
            <Input autoComplete="organization" />
          </Form.Item>
        )}

        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: 'Vui lòng nhập email.' },
            { type: 'email', message: 'Email không hợp lệ.' },
          ]}
        >
          <Input type="email" autoComplete="email" />
        </Form.Item>

        <Form.Item
          name="password"
          label="Mật khẩu"
          extra="Ít nhất 8 ký tự."
          rules={[
            { required: true, message: 'Vui lòng nhập mật khẩu.' },
            { min: 8, message: 'Mật khẩu cần ít nhất 8 ký tự.' },
            { max: 72, message: 'Mật khẩu tối đa 72 ký tự.' },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>

        <Form.Item
          name="confirmPassword"
          label="Nhập lại mật khẩu"
          dependencies={['password']}
          rules={[
            { required: true, message: 'Vui lòng nhập lại mật khẩu.' },
            ({ getFieldValue }) => ({
              validator: (_, value) =>
                !value || value === getFieldValue('password')
                  ? Promise.resolve()
                  : Promise.reject(new Error('Hai mật khẩu không khớp.')),
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>

        <Form.Item>
          <Button type="primary" htmlType="submit" block loading={submitting}>
            Đăng ký
          </Button>
        </Form.Item>
      </Form>
    </AuthCard>
  )
}

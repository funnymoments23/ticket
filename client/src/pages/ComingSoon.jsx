import { Result } from 'antd'

// Trang giữ chỗ cho các màn hình chưa làm, để điều hướng theo vai trò dùng được ngay.
export default function ComingSoon({ title }) {
  return <Result status="info" title={title} subTitle="Trang này đang được xây dựng." />
}

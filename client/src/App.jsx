import { useEffect, useState } from 'react'
import { Alert, Flex, Typography } from 'antd'

// Trang tạm của T1: chỉ để thấy frontend gọi được API. T5 sẽ thay bằng khung giao diện thật.
export default function App() {
  const [api, setApi] = useState('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => setApi(res.ok ? 'up' : 'down'))
      .catch(() => setApi('down'))
  }, [])

  return (
    <Flex vertical align="center" gap="middle" style={{ padding: 48 }}>
      <Typography.Title>Đặt vé sự kiện</Typography.Title>
      {api === 'checking' && <Alert type="info" showIcon message="Đang kiểm tra kết nối tới API…" />}
      {api === 'up' && <Alert type="success" showIcon message="Đã kết nối tới API." />}
      {api === 'down' && <Alert type="error" showIcon message="Không kết nối được tới API." />}
    </Flex>
  )
}

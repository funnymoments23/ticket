import { Empty, Typography } from 'antd'

// Danh sách sự kiện công khai. Phần tải và hiển thị sự kiện sẽ được thêm ở việc T9.
export default function Home() {
  return (
    <>
      <Typography.Title level={2}>Sự kiện sắp diễn ra</Typography.Title>
      <Empty description="Chưa có sự kiện nào." />
    </>
  )
}

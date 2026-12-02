import { Button, Result } from 'antd'
import { useNavigate } from 'react-router'
import { paths } from '../auth/access.js'

export default function NotFound() {
  const navigate = useNavigate()

  return (
    <Result
      status="404"
      title="Không tìm thấy trang"
      subTitle="Đường dẫn này không tồn tại hoặc đã bị xoá."
      extra={
        <Button type="primary" onClick={() => navigate(paths.home)}>
          Về trang sự kiện
        </Button>
      }
    />
  )
}

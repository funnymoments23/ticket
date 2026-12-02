import { useQuery } from '@tanstack/react-query'
import { Button, Result } from 'antd'
import { Link, useNavigate, useParams } from 'react-router'
import { eventKeys, getEvent } from '../api/events.js'
import { paths } from '../auth/access.js'
import EventInfo from '../components/EventInfo.jsx'
import PageSpin from '../components/PageSpin.jsx'

export default function EventDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: event, isPending, error, refetch } = useQuery({
    queryKey: eventKeys.detail(id),
    queryFn: ({ signal }) => getEvent(id, { signal }),
  })

  if (isPending) return <PageSpin />

  if (error) {
    const missing = error.status === 404
    return (
      <Result
        status={missing ? '404' : 'error'}
        title={missing ? 'Không tìm thấy sự kiện' : 'Không tải được sự kiện'}
        subTitle={missing ? 'Sự kiện này không tồn tại hoặc chưa được công bố.' : error.message}
        extra={
          missing ? (
            <Button type="primary" onClick={() => navigate(paths.home)}>
              Xem các sự kiện khác
            </Button>
          ) : (
            <Button type="primary" onClick={() => refetch()}>
              Thử lại
            </Button>
          )
        }
      />
    )
  }

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <Link to={paths.home} style={{ display: 'inline-block', marginBottom: 16 }}>
        ← Tất cả sự kiện
      </Link>
      <EventInfo event={event} />
    </div>
  )
}

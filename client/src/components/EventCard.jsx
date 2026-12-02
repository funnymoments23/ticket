import { Card, Typography } from 'antd'
import { Link } from 'react-router'
import { paths } from '../auth/access.js'
import { formatDateTimeRange } from '../utils/datetime.js'
import { formatVnd } from '../utils/money.js'
import EventBanner from './EventBanner.jsx'

// Một ô trong danh sách sự kiện công khai. Cả ô là một đường dẫn tới trang chi tiết.
export default function EventCard({ event }) {
  return (
    <Link to={paths.event(event.id)} style={{ display: 'block', height: '100%' }}>
      <Card
        hoverable
        style={{ height: '100%' }}
        cover={<EventBanner src={event.bannerUrl} alt={`Ảnh bìa của ${event.title}`} height={180} />}
      >
        <Typography.Title level={5} ellipsis={{ rows: 2 }} style={{ marginTop: 0 }}>
          {event.title}
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 4 }}>
          {formatDateTimeRange(event.startAt, event.endAt)}
        </Typography.Paragraph>
        <Typography.Paragraph type="secondary" ellipsis style={{ marginBottom: 12 }}>
          {event.venue}
        </Typography.Paragraph>
        <Typography.Text strong>
          {event.minPrice === null ? 'Chưa có giá vé' : `Từ ${formatVnd(event.minPrice)}`}
        </Typography.Text>
      </Card>
    </Link>
  )
}

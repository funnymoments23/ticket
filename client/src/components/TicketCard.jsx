import { Card, Flex, QRCode, Tag, Typography } from 'antd'
import { Link } from 'react-router'
import { paths } from '../auth/access.js'
import { formatDateTime, formatDateTimeRange } from '../utils/datetime.js'

// Mỗi vé một thẻ: mã QR chỉ chứa mã vé để ban tổ chức quét khi check-in.
export default function TicketCard({ ticket }) {
  const { event, ticketType } = ticket

  return (
    <Card>
      <Flex gap="large" align="center" wrap>
        <div role="img" aria-label={`Mã QR vé ${ticket.code}`}>
          <QRCode type="svg" value={ticket.code} size={168} errorLevel="M" />
        </div>

        <Flex vertical gap={4} style={{ flex: 1, minWidth: 220 }}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            <Link to={paths.event(event.id)}>{event.title}</Link>
          </Typography.Title>
          <Typography.Text strong>{`Hạng vé: ${ticketType.name}`}</Typography.Text>
          <Typography.Text>{formatDateTimeRange(event.startAt, event.endAt)}</Typography.Text>
          <Typography.Text type="secondary">{event.venue}</Typography.Text>
          <Typography.Text type="secondary">
            Mã vé: <Typography.Text code>{ticket.code}</Typography.Text>
          </Typography.Text>
          {ticket.checkedInAt ? (
            <Tag color="green" style={{ alignSelf: 'flex-start' }}>
              Đã check-in lúc {formatDateTime(ticket.checkedInAt)}
            </Tag>
          ) : null}
          <Typography.Text>
            <Link to={paths.order(ticket.order.id)}>Đơn {ticket.order.code}</Link>
          </Typography.Text>
        </Flex>
      </Flex>
    </Card>
  )
}

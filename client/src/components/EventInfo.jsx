import { Card, Flex, Tag, Typography } from 'antd'
import { saleStateInfo } from '../events/sale.js'
import { formatDateTimeRange } from '../utils/datetime.js'
import { formatVnd } from '../utils/money.js'
import EventBanner from './EventBanner.jsx'

// Nội dung trang chi tiết sự kiện công khai. Tách khỏi phần tải dữ liệu để kiểm thử được.
export default function EventInfo({ event }) {
  return (
    <Flex vertical gap="large">
      <EventBanner src={event.bannerUrl} alt={`Ảnh bìa của ${event.title}`} height={320} rounded />

      <div>
        <Typography.Title level={2} style={{ marginTop: 0 }}>
          {event.title}
        </Typography.Title>
        <Typography.Paragraph style={{ marginBottom: 4 }}>
          <Typography.Text strong>Thời gian: </Typography.Text>
          {formatDateTimeRange(event.startAt, event.endAt)}
        </Typography.Paragraph>
        <Typography.Paragraph style={{ marginBottom: 4 }}>
          <Typography.Text strong>Địa điểm: </Typography.Text>
          {event.venue}
        </Typography.Paragraph>
        <Typography.Paragraph style={{ marginBottom: 0 }}>
          <Typography.Text strong>Nhà tổ chức: </Typography.Text>
          {event.organizerName}
        </Typography.Paragraph>
      </div>

      <Card title="Hạng vé">
        {event.ticketTypes.length === 0 ? (
          <Typography.Text type="secondary">Sự kiện chưa có hạng vé nào.</Typography.Text>
        ) : (
          <Flex vertical gap="middle">
            {event.ticketTypes.map((ticketType) => {
              const state = saleStateInfo(ticketType)
              return (
                <Flex key={ticketType.id} justify="space-between" align="center" gap="middle" wrap>
                  <div>
                    <Typography.Text strong>{ticketType.name}</Typography.Text>
                    <br />
                    <Typography.Text>{formatVnd(ticketType.price)}</Typography.Text>
                  </div>
                  <Tag color={state.color} style={{ marginInlineEnd: 0 }}>
                    {state.text}
                  </Tag>
                </Flex>
              )
            })}
          </Flex>
        )}
      </Card>

      <div>
        <Typography.Title level={4}>Giới thiệu</Typography.Title>
        {/* Mô tả là văn bản thuần do nhà tổ chức nhập; chỉ giữ xuống dòng, không dựng thành HTML. */}
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{event.description}</Typography.Paragraph>
      </div>
    </Flex>
  )
}

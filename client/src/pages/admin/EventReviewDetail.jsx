import { Descriptions, Flex, Image, Table, Tag, Typography } from 'antd'
import { eventStatus } from '../../events/status.js'
import { formatDateTime, formatDateTimeRange } from '../../utils/datetime.js'
import { formatVnd, groupThousands } from '../../utils/money.js'

const ticketTypeColumns = [
  { title: 'Hạng vé', dataIndex: 'name', key: 'name' },
  { title: 'Giá', dataIndex: 'price', key: 'price', align: 'right', render: formatVnd },
  { title: 'Số lượng', dataIndex: 'quantityTotal', key: 'quantityTotal', align: 'right', render: groupThousands },
]

// Toàn bộ những gì admin cần đọc để quyết định duyệt hay từ chối một sự kiện.
export default function EventReviewDetail({ event }) {
  const status = eventStatus(event.status)

  return (
    <Flex vertical gap="large">
      {event.bannerUrl ? (
        <Image
          src={event.bannerUrl}
          alt={`Ảnh bìa của ${event.title}`}
          style={{ maxWidth: '100%', maxHeight: 280, objectFit: 'cover', borderRadius: 8 }}
        />
      ) : (
        <Typography.Text type="secondary">Sự kiện không có ảnh bìa.</Typography.Text>
      )}

      <Descriptions
        column={1}
        size="small"
        items={[
          { key: 'status', label: 'Trạng thái', children: <Tag color={status.color}>{status.label}</Tag> },
          { key: 'time', label: 'Thời gian', children: formatDateTimeRange(event.startAt, event.endAt) },
          { key: 'venue', label: 'Địa điểm', children: event.venue },
          {
            key: 'organizer',
            label: 'Nhà tổ chức',
            children: `${event.organizer.organizationName ?? event.organizer.fullName} (${event.organizer.fullName}, ${event.organizer.email})`,
          },
          ...(event.reviewedAt
            ? [{ key: 'reviewedAt', label: 'Xử lý lúc', children: formatDateTime(event.reviewedAt) }]
            : []),
          ...(event.rejectReason ? [{ key: 'reason', label: 'Lý do từ chối', children: event.rejectReason }] : []),
        ]}
      />

      <div>
        <Typography.Title level={5}>Mô tả</Typography.Title>
        {/* Mô tả là văn bản thuần do nhà tổ chức nhập; chỉ giữ xuống dòng, không dựng thành HTML. */}
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap', marginBottom: 0 }}>{event.description}</Typography.Paragraph>
      </div>

      <div>
        <Typography.Title level={5}>Hạng vé</Typography.Title>
        <Table rowKey="id" size="small" columns={ticketTypeColumns} dataSource={event.ticketTypes} pagination={false} />
      </div>
    </Flex>
  )
}

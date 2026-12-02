import { Alert, Card, Descriptions, Flex, Table, Tag, Typography } from 'antd'
import { Link } from 'react-router'
import { paths } from '../auth/access.js'
import { effectiveStatus, formatCountdown, orderStatus, remainingMs } from '../orders/order.js'
import { formatDateTime, formatDateTimeRange } from '../utils/datetime.js'
import { formatVnd } from '../utils/money.js'

const itemColumns = [
  { title: 'Hạng vé', dataIndex: 'name', key: 'name' },
  { title: 'Đơn giá', dataIndex: 'unitPrice', key: 'unitPrice', align: 'right', render: formatVnd },
  { title: 'Số lượng', dataIndex: 'quantity', key: 'quantity', align: 'right' },
  {
    title: 'Thành tiền',
    key: 'subtotal',
    align: 'right',
    render: (_, item) => formatVnd(item.unitPrice * item.quantity),
  },
]

// Lời giải thích cho từng trạng thái đơn, để người mua biết chuyện gì đã xảy ra và làm gì tiếp.
function statusNotice(order, status, now) {
  switch (status) {
    case 'PENDING':
      return (
        <Alert
          type="info"
          showIcon
          // Nội dung đổi mỗi giây; "status" để trình đọc màn hình không đọc lại liên tục như với "alert".
          role="status"
          aria-live="off"
          title={
            <span>
              Vé đang được giữ cho bạn. Thời gian còn lại:{' '}
              <strong role="timer" style={{ fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>
                {formatCountdown(remainingMs(order, now))}
              </strong>
            </span>
          }
          description={`Hết thời gian này mà đơn chưa được thanh toán thì vé sẽ được trả lại để người khác mua. Giữ đến ${formatDateTime(order.expiresAt)}.`}
        />
      )
    case 'EXPIRED':
      return (
        <Alert
          type="warning"
          showIcon
          title="Đã hết thời gian giữ vé"
          description="Đơn không được thanh toán trong 10 phút nên vé đã được trả lại. Bạn có thể quay lại trang sự kiện để đặt đơn mới nếu còn vé."
        />
      )
    case 'CANCELLED':
      return <Alert type="info" showIcon title="Đơn đã bị huỷ" description="Vé trong đơn đã được trả lại. Bạn chưa bị trừ tiền." />
    case 'PAID':
      return (
        <Alert
          type="success"
          showIcon
          title="Thanh toán thành công"
          description={order.paidAt ? `Đã thanh toán lúc ${formatDateTime(order.paidAt)}.` : undefined}
        />
      )
    case 'LATE_PAYMENT':
      return (
        <Alert
          type="error"
          showIcon
          title="Thanh toán đến sau khi đơn hết hạn"
          description="Tiền đã được ghi nhận nhưng vé không còn để giữ lại. Ban tổ chức sẽ liên hệ để xử lý cho bạn."
        />
      )
    default:
      return null
  }
}

// Nội dung trang chi tiết đơn. `now` (mili giây) do trang truyền vào và cập nhật mỗi giây để đồng hồ chạy.
// `actions` là các nút thao tác, chỉ hiện khi đơn còn đang giữ chỗ.
export default function OrderView({ order, now, actions }) {
  const status = effectiveStatus(order, now)
  const statusInfo = orderStatus(status)

  return (
    <Flex vertical gap="large">
      <Flex align="center" gap="middle" wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Đơn hàng {order.code}
        </Typography.Title>
        <Tag color={statusInfo.color} style={{ marginInlineEnd: 0 }}>
          {statusInfo.label}
        </Tag>
      </Flex>

      {statusNotice(order, status, now)}

      <Card>
        <Descriptions
          column={1}
          size="small"
          items={[
            {
              key: 'event',
              label: 'Sự kiện',
              children: <Link to={paths.event(order.event.id)}>{order.event.title}</Link>,
            },
            { key: 'time', label: 'Thời gian', children: formatDateTimeRange(order.event.startAt, order.event.endAt) },
            { key: 'venue', label: 'Địa điểm', children: order.event.venue },
            { key: 'createdAt', label: 'Đặt lúc', children: formatDateTime(order.createdAt) },
          ]}
        />
      </Card>

      <Table
        rowKey="ticketTypeId"
        columns={itemColumns}
        dataSource={order.items}
        pagination={false}
        summary={() => (
          <Table.Summary.Row>
            <Table.Summary.Cell index={0} colSpan={3}>
              <Typography.Text strong>Tổng tiền</Typography.Text>
            </Table.Summary.Cell>
            <Table.Summary.Cell index={3} align="right">
              <Typography.Text strong>{formatVnd(order.totalAmount)}</Typography.Text>
            </Table.Summary.Cell>
          </Table.Summary.Row>
        )}
      />

      {status === 'PENDING' && actions && <Flex justify="flex-end">{actions}</Flex>}
    </Flex>
  )
}

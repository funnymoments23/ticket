import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Card, Empty, Flex, Result, Table, Tag, Typography } from 'antd'
import { Link, useNavigate, useParams } from 'react-router'
import {
  getOrganizerEvent,
  getOrganizerEventStats,
  listOrganizerEventOrders,
  organizerEventKeys,
} from '../../api/organizer-events.js'
import { paths } from '../../auth/access.js'
import PageSpin from '../../components/PageSpin.jsx'
import { eventStatus } from '../../events/status.js'
import { effectiveStatus, orderStatus, ticketCount } from '../../orders/order.js'
import { formatDateTime } from '../../utils/datetime.js'
import { formatVnd } from '../../utils/money.js'

const ticketTypeColumns = [
  { title: 'Hạng vé', dataIndex: 'name', key: 'name' },
  { title: 'Giá', dataIndex: 'price', key: 'price', align: 'right', render: formatVnd },
  { title: 'Đã bán', dataIndex: 'sold', key: 'sold', align: 'right' },
  { title: 'Doanh thu', dataIndex: 'revenue', key: 'revenue', align: 'right', render: formatVnd },
  { title: 'Đã check-in', dataIndex: 'checkedIn', key: 'checkedIn', align: 'right' },
]

function orderColumns(now) {
  return [
    { title: 'Mã đơn', dataIndex: 'code', key: 'code' },
    {
      title: 'Người mua',
      key: 'buyer',
      render: (_, order) => (
        <>
          {order.buyer.fullName}
          <br />
          <Typography.Text type="secondary">{order.buyer.email}</Typography.Text>
        </>
      ),
    },
    { title: 'Đặt lúc', dataIndex: 'createdAt', key: 'createdAt', render: formatDateTime },
    {
      title: 'Hạng vé',
      key: 'items',
      render: (_, order) => order.items.map((item) => `${item.name} ×${item.quantity}`).join(', '),
    },
    { title: 'Số vé', key: 'tickets', align: 'right', render: (_, order) => ticketCount(order) },
    { title: 'Tổng tiền', dataIndex: 'totalAmount', key: 'totalAmount', align: 'right', render: formatVnd },
    {
      title: 'Trạng thái',
      key: 'status',
      render: (_, order) => {
        const status = orderStatus(effectiveStatus(order, now))
        return <Tag color={status.color}>{status.label}</Tag>
      },
    },
  ]
}

function SummaryCard({ label, value }) {
  return (
    <Card size="small" style={{ flex: '1 1 180px' }}>
      <Typography.Text type="secondary">{label}</Typography.Text>
      <div>
        <Typography.Title level={3} style={{ margin: '4px 0 0' }}>
          {value}
        </Typography.Title>
      </div>
    </Card>
  )
}

export function EventStats({ stats }) {
  return (
    <>
      <Card title="Tổng quan">
        <Flex gap="middle" wrap>
          <SummaryCard label="Vé đã bán" value={stats.totals.sold} />
          <SummaryCard label="Doanh thu" value={formatVnd(stats.totals.revenue)} />
          <SummaryCard label="Đã check-in" value={stats.totals.checkedIn} />
        </Flex>
      </Card>

      <Card title="Theo từng hạng vé">
        <Table
          rowKey="id"
          columns={ticketTypeColumns}
          dataSource={stats.ticketTypes}
          pagination={false}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: <Empty description="Sự kiện chưa có hạng vé." /> }}
          summary={() =>
            stats.ticketTypes.length > 0 ? (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={2}>
                  <Typography.Text strong>Tổng cộng</Typography.Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={2} align="right">
                  <Typography.Text strong>{stats.totals.sold}</Typography.Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={3} align="right">
                  <Typography.Text strong>{formatVnd(stats.totals.revenue)}</Typography.Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={4} align="right">
                  <Typography.Text strong>{stats.totals.checkedIn}</Typography.Text>
                </Table.Summary.Cell>
              </Table.Summary.Row>
            ) : null
          }
        />
      </Card>
    </>
  )
}

export function EventOrders({ orders, now, loading = false }) {
  return (
    <Table
      rowKey="id"
      columns={orderColumns(now)}
      dataSource={orders}
      loading={loading}
      pagination={orders.length > 10 ? { pageSize: 10 } : false}
      scroll={{ x: 'max-content' }}
      locale={{ emptyText: loading ? 'Đang tải danh sách đơn...' : <Empty description="Sự kiện chưa có đơn nào." /> }}
    />
  )
}

function DashboardHeader({ event }) {
  const status = eventStatus(event.status)
  return (
    <div>
      <Link to={paths.organizerEvents}>← Sự kiện của tôi</Link>
      <Flex align="center" gap="small" wrap style={{ marginTop: 8 }}>
        <Typography.Title level={2} style={{ margin: 0 }}>
          {event.title}
        </Typography.Title>
        <Tag color={status.color}>{status.label}</Tag>
      </Flex>
      <Flex gap="middle" wrap style={{ marginTop: 8 }}>
        <Link to={paths.organizerEvent(event.id)}>Sửa sự kiện</Link>
        {event.status === 'APPROVED' && <Link to={paths.organizerEventCheckIn(event.id)}>Check-in</Link>}
      </Flex>
    </div>
  )
}

export default function EventDashboard() {
  const { id } = useParams()
  const navigate = useNavigate()

  const eventQuery = useQuery({
    queryKey: organizerEventKeys.detail(id),
    queryFn: () => getOrganizerEvent(id),
  })
  const statsQuery = useQuery({
    queryKey: organizerEventKeys.stats(id),
    queryFn: ({ signal }) => getOrganizerEventStats(id, { signal }),
    refetchOnMount: 'always',
  })
  const ordersQuery = useQuery({
    queryKey: organizerEventKeys.orders(id),
    queryFn: ({ signal }) => listOrganizerEventOrders(id, { signal }),
    refetchOnMount: 'always',
  })

  if (eventQuery.isPending) return <PageSpin />

  if (eventQuery.error) {
    const missing = eventQuery.error.status === 404
    return (
      <Result
        status={missing ? '404' : 'error'}
        title={missing ? 'Không tìm thấy sự kiện' : 'Không tải được sự kiện'}
        subTitle={missing ? 'Sự kiện này không tồn tại hoặc không thuộc về bạn.' : eventQuery.error.message}
        extra={
          <Flex gap="small">
            {!missing && (
              <Button type="primary" onClick={() => eventQuery.refetch()}>
                Thử lại
              </Button>
            )}
            <Button type={missing ? 'primary' : 'default'} onClick={() => navigate(paths.organizerEvents)}>
              Về danh sách sự kiện
            </Button>
          </Flex>
        }
      />
    )
  }

  return (
    <Flex vertical gap="middle" style={{ maxWidth: 1000 }}>
      <DashboardHeader event={eventQuery.data} />

      {statsQuery.error && (
        <Alert
          type="error"
          showIcon
          title="Không tải được thống kê"
          description={statsQuery.error.message}
          action={<Button onClick={() => statsQuery.refetch()}>Thử lại</Button>}
        />
      )}
      {statsQuery.isPending && <PageSpin />}
      {statsQuery.data && <EventStats stats={statsQuery.data} />}

      <Card title="Đơn của sự kiện">
        {ordersQuery.error ? (
          <Alert
            type="error"
            showIcon
            title="Không tải được danh sách đơn"
            description={ordersQuery.error.message}
            action={<Button onClick={() => ordersQuery.refetch()}>Thử lại</Button>}
          />
        ) : (
          <EventOrders
            orders={ordersQuery.data ?? []}
            now={ordersQuery.dataUpdatedAt}
            loading={ordersQuery.isPending}
          />
        )}
      </Card>
    </Flex>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Empty, Table, Tag, Typography } from 'antd'
import { Link, useNavigate } from 'react-router'
import { listOrders, orderKeys } from '../api/orders.js'
import { paths } from '../auth/access.js'
import { effectiveStatus, orderStatus, ticketCount } from '../orders/order.js'
import { formatDateTime } from '../utils/datetime.js'
import { formatVnd } from '../utils/money.js'

export default function MyOrders() {
  const navigate = useNavigate()
  const { data: orders = [], isPending, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: orderKeys.list,
    queryFn: ({ signal }) => listOrders({ signal }),
    // Trạng thái đơn tự đổi theo thời gian (hết hạn, thanh toán), nên mỗi lần mở trang đều tải lại.
    refetchOnMount: 'always',
  })

  const columns = [
    {
      title: 'Sự kiện',
      key: 'event',
      render: (_, order) => <Link to={paths.order(order.id)}>{order.event.title}</Link>,
    },
    { title: 'Mã đơn', dataIndex: 'code', key: 'code' },
    { title: 'Đặt lúc', dataIndex: 'createdAt', key: 'createdAt', render: formatDateTime },
    { title: 'Số vé', key: 'tickets', align: 'right', render: (_, order) => ticketCount(order) },
    { title: 'Tổng tiền', dataIndex: 'totalAmount', key: 'totalAmount', align: 'right', render: formatVnd },
    {
      title: 'Trạng thái',
      key: 'status',
      render: (_, order) => {
        const status = orderStatus(effectiveStatus(order, dataUpdatedAt))
        return <Tag color={status.color}>{status.label}</Tag>
      },
    },
    {
      key: 'action',
      align: 'right',
      render: (_, order) => <Link to={paths.order(order.id)}>Xem đơn</Link>,
    },
  ]

  return (
    <div>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Đơn của tôi
      </Typography.Title>

      {error && (
        <Alert
          type="error"
          showIcon
          title="Không tải được danh sách đơn"
          description={error.message}
          action={<Button onClick={() => refetch()}>Thử lại</Button>}
          style={{ marginBottom: error && orders.length > 0 ? 16 : 0 }}
        />
      )}

      {!(error && orders.length === 0) && (
        <Table
          rowKey="id"
          columns={columns}
          dataSource={orders}
          loading={isPending}
          pagination={orders.length > 10 ? { pageSize: 10 } : false}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: isPending ? (
              'Đang tải danh sách đơn...'
            ) : (
              <Empty description="Bạn chưa có đơn nào.">
                <Button type="primary" onClick={() => navigate(paths.home)}>
                  Xem các sự kiện
                </Button>
              </Empty>
            ),
          }}
        />
      )}
    </div>
  )
}

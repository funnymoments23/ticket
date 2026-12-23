import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Empty, Flex, Space, Table, Tag, Typography } from 'antd'
import { Link, useNavigate } from 'react-router'
import { listOrganizerEvents, organizerEventKeys } from '../../api/organizer-events.js'
import { paths } from '../../auth/access.js'
import { eventStatus } from '../../events/status.js'
import { formatDateTimeRange } from '../../utils/datetime.js'

const columns = [
  {
    title: 'Sự kiện',
    key: 'title',
    render: (_, event) => (
      <>
        <Link to={paths.organizerEvent(event.id)}>{event.title}</Link>
        <br />
        <Typography.Text type="secondary">{event.venue}</Typography.Text>
      </>
    ),
  },
  {
    title: 'Thời gian',
    key: 'time',
    render: (_, event) => formatDateTimeRange(event.startAt, event.endAt),
  },
  {
    title: 'Trạng thái',
    dataIndex: 'status',
    key: 'status',
    render: (status) => {
      const { label, color } = eventStatus(status)
      return <Tag color={color}>{label}</Tag>
    },
  },
  {
    title: '',
    key: 'actions',
    align: 'right',
    render: (_, event) => (
      <Space>
        <Link to={paths.organizerEventDashboard(event.id)}>Tổng quan</Link>
        {event.status === 'APPROVED' && <Link to={paths.organizerEventCheckIn(event.id)}>Check-in</Link>}
      </Space>
    ),
  },
]

export default function EventList() {
  const navigate = useNavigate()
  const { data: events, isPending, error, refetch } = useQuery({
    queryKey: organizerEventKeys.all,
    queryFn: listOrganizerEvents,
  })

  const createButton = (
    <Button type="primary" onClick={() => navigate(paths.organizerEventNew)}>
      Tạo sự kiện
    </Button>
  )

  return (
    <>
      <Flex justify="space-between" align="center" wrap gap="small" style={{ marginBottom: 16 }}>
        <Typography.Title level={2} style={{ margin: 0 }}>
          Sự kiện của tôi
        </Typography.Title>
        {events?.length > 0 && createButton}
      </Flex>

      {error ? (
        <Alert
          type="error"
          showIcon
          title="Không tải được danh sách sự kiện."
          description={error.message}
          action={<Button onClick={() => refetch()}>Thử lại</Button>}
        />
      ) : (
        <Table
          rowKey="id"
          columns={columns}
          dataSource={events ?? []}
          loading={isPending}
          pagination={false}
          scroll={{ x: 'max-content' }}
          locale={{
            emptyText: isPending ? (
              'Đang tải danh sách sự kiện...'
            ) : (
              <Empty description="Bạn chưa có sự kiện nào. Tạo sự kiện đầu tiên để bắt đầu bán vé.">
                {createButton}
              </Empty>
            ),
          }}
        />
      )}
    </>
  )
}

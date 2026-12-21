import { useQuery } from '@tanstack/react-query'
import { Alert, Button, Empty, Flex, Typography } from 'antd'
import { useNavigate } from 'react-router'
import { listTickets, ticketKeys } from '../api/tickets.js'
import { paths } from '../auth/access.js'
import PageSpin from '../components/PageSpin.jsx'
import TicketCard from '../components/TicketCard.jsx'

export default function MyTickets() {
  const navigate = useNavigate()
  const { data: tickets = [], isPending, error, refetch } = useQuery({
    queryKey: ticketKeys.list,
    queryFn: ({ signal }) => listTickets({ signal }),
    // Vé chỉ có sau khi thanh toán xong, nên mỗi lần mở trang đều tải lại.
    refetchOnMount: 'always',
  })

  return (
    <div>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Vé của tôi
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Mỗi vé có một mã QR riêng. Đưa mã QR cho ban tổ chức khi vào cửa để check-in.
      </Typography.Paragraph>

      {error ? (
        <Alert
          type="error"
          showIcon
          title="Không tải được danh sách vé"
          description={error.message}
          action={<Button onClick={() => refetch()}>Thử lại</Button>}
        />
      ) : isPending ? (
        <PageSpin />
      ) : tickets.length === 0 ? (
        <Empty description="Bạn chưa có vé nào.">
          <Button type="primary" onClick={() => navigate(paths.home)}>
            Xem các sự kiện
          </Button>
        </Empty>
      ) : (
        <Flex vertical gap="middle">
          {tickets.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </Flex>
      )}
    </div>
  )
}

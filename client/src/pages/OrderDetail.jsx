import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { App, Button, Flex, Popconfirm, Result } from 'antd'
import { Link, useNavigate, useParams } from 'react-router'
import { eventKeys } from '../api/events.js'
import { cancelOrder, getOrder, orderKeys, payOrder } from '../api/orders.js'
import { paths } from '../auth/access.js'
import OrderView from '../components/OrderView.jsx'
import PageSpin from '../components/PageSpin.jsx'
import { effectiveStatus } from '../orders/order.js'
import { useNow } from '../orders/use-now.js'

// Sau khi đồng hồ về 0, máy chủ cần tối đa 30 giây để chuyển đơn sang EXPIRED; hỏi lại cho tới lúc đó.
const EXPIRY_POLL_MS = 5000

export default function OrderDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { message } = App.useApp()

  const { data: order, isPending, error, refetch } = useQuery({
    queryKey: orderKeys.detail(id),
    queryFn: ({ signal }) => getOrder(id, { signal }),
    // Đồng hồ đã về 0 nhưng máy chủ chưa kịp đổi trạng thái đơn: hỏi lại cho tới khi đơn hết PENDING.
    refetchInterval: (query) => {
      const current = query.state.data
      return current?.status === 'PENDING' && effectiveStatus(current, Date.now()) === 'EXPIRED' ? EXPIRY_POLL_MS : false
    },
  })

  // Trang dựng lại mỗi giây khi đơn còn giữ chỗ, nhờ đó đồng hồ chạy và refetchInterval ở trên được tính lại.
  const now = useNow(order?.status === 'PENDING')

  const cancel = useMutation({
    mutationFn: () => cancelOrder(id),
    onSuccess: (cancelled) => {
      queryClient.setQueryData(orderKeys.detail(id), cancelled)
      queryClient.invalidateQueries({ queryKey: orderKeys.list })
      queryClient.invalidateQueries({ queryKey: eventKeys.detail(cancelled.event.id) })
      message.success('Đã huỷ đơn. Vé đã được trả lại.')
    },
    onError: (err) => {
      message.error(err.message)
      // Thường là đơn vừa hết hạn hoặc đã đổi trạng thái ở nơi khác: tải lại để hiện đúng.
      refetch()
    },
  })

  const pay = useMutation({
    mutationFn: () => payOrder(id),
    // Rời trang sang VNPay; trả tiền xong VNPay chuyển về lại trang này và trang tự tải trạng thái mới.
    onSuccess: (paymentUrl) => window.location.assign(paymentUrl),
    onError: (err) => {
      message.error(err.message)
      refetch()
    },
  })

  if (isPending) return <PageSpin />

  if (error) {
    const missing = error.status === 404
    return (
      <Result
        status={missing ? '404' : 'error'}
        title={missing ? 'Không tìm thấy đơn hàng' : 'Không tải được đơn hàng'}
        subTitle={missing ? 'Đơn này không tồn tại hoặc không thuộc tài khoản của bạn.' : error.message}
        extra={
          missing ? (
            <Button type="primary" onClick={() => navigate(paths.myOrders)}>
              Về đơn của tôi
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
      <Link to={paths.myOrders} style={{ display: 'inline-block', marginBottom: 16 }}>
        ← Đơn của tôi
      </Link>
      <OrderView
        order={order}
        now={now}
        actions={
          <Flex gap="small">
            <Popconfirm
              title="Huỷ đơn này?"
              description="Vé đang giữ sẽ được trả lại để người khác mua."
              okText="Huỷ đơn"
              cancelText="Không"
              okButtonProps={{ danger: true }}
              onConfirm={() => cancel.mutateAsync().catch(() => {})}
            >
              <Button danger loading={cancel.isPending} disabled={pay.isPending}>
                Huỷ đơn
              </Button>
            </Popconfirm>
            <Button type="primary" loading={pay.isPending} disabled={cancel.isPending} onClick={() => pay.mutate()}>
              Thanh toán qua VNPay
            </Button>
          </Flex>
        }
      />
    </div>
  )
}

import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Result } from 'antd'
import { Link, useNavigate, useParams } from 'react-router'
import { eventKeys, getEvent } from '../api/events.js'
import { createOrder, listOrders, orderKeys } from '../api/orders.js'
import { subscribeAvailability } from '../api/socket.js'
import { paths } from '../auth/access.js'
import { useAuth } from '../auth/auth-context.js'
import EventInfo from '../components/EventInfo.jsx'
import PageSpin from '../components/PageSpin.jsx'
import { applyAvailability } from '../events/sale.js'
import { activeHold } from '../orders/order.js'

export default function EventDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const isBuyer = user?.role === 'BUYER'

  const { data: event, isPending, error, refetch } = useQuery({
    queryKey: eventKeys.detail(id),
    queryFn: ({ signal }) => getEvent(id, { signal }),
  })

  // Người mua chỉ có một đơn giữ chỗ cho mỗi sự kiện; nếu đang có thì dẫn về đơn đó thay vì cho chọn vé.
  const { data: orders = [], dataUpdatedAt } = useQuery({
    queryKey: orderKeys.list,
    queryFn: ({ signal }) => listOrders({ signal }),
    enabled: isBuyer,
  })

  const hold = useMutation({
    mutationFn: (items) => createOrder({ eventId: event.id, items }),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(order.id), order)
      queryClient.invalidateQueries({ queryKey: orderKeys.list })
      queryClient.invalidateQueries({ queryKey: eventKeys.detail(id) })
      navigate(paths.order(order.id))
    },
    onError: (err) => {
      // Dù lỗi gì thì số vé còn lại trên màn hình cũng có thể đã cũ: tải lại để người dùng chọn lại cho đúng.
      queryClient.invalidateQueries({ queryKey: eventKeys.detail(id) })
      if (err.code === 'HOLD_EXISTS') queryClient.invalidateQueries({ queryKey: orderKeys.list })
    },
  })

  // Sự kiện đã có dữ liệu mới mở kết nối tới phòng của nó. Sau mỗi lần kết nối lại,
  // trang tải lại qua REST rồi mới vào phòng để không bỏ lỡ cập nhật số vé.
  const hasEvent = Boolean(event)
  useEffect(() => {
    if (!hasEvent) return undefined
    return subscribeAvailability(id, {
      onConnected: () => queryClient.refetchQueries({ queryKey: eventKeys.detail(id), exact: true }),
      onAvailability: (update) => {
        queryClient.setQueryData(eventKeys.detail(id), (current) => applyAvailability(current, update))
      },
    })
  }, [id, queryClient, hasEvent])

  if (isPending) return <PageSpin />

  if (error) {
    const missing = error.status === 404
    return (
      <Result
        status={missing ? '404' : 'error'}
        title={missing ? 'Không tìm thấy sự kiện' : 'Không tải được sự kiện'}
        subTitle={missing ? 'Sự kiện này không tồn tại hoặc chưa được công bố.' : error.message}
        extra={
          missing ? (
            <Button type="primary" onClick={() => navigate(paths.home)}>
              Xem các sự kiện khác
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

  const existingHold = isBuyer ? activeHold(orders, event.id, dataUpdatedAt) : null

  const picker = {
    mode: isBuyer ? 'buyer' : user ? 'view' : 'guest',
    onSubmit: (items) => hold.mutate(items),
    onLogin: () => navigate(paths.login, { state: { from: paths.event(id) } }),
    submitting: hold.isPending,
    error: hold.error,
    notice: existingHold && (
      <Alert
        type="info"
        showIcon
        title="Bạn đang giữ vé cho sự kiện này"
        description="Hãy thanh toán hoặc huỷ đơn đang giữ trước khi đặt đơn mới."
        action={
          <Button type="primary" onClick={() => navigate(paths.order(existingHold.id))}>
            Xem đơn
          </Button>
        }
      />
    ),
  }

  return (
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      <Link to={paths.home} style={{ display: 'inline-block', marginBottom: 16 }}>
        ← Tất cả sự kiện
      </Link>
      <EventInfo event={event} picker={picker} />
    </div>
  )
}

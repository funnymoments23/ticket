import { useState } from 'react'
import { Alert, Button, Card, Divider, Flex, InputNumber, Tag, Typography } from 'antd'
import { saleStateInfo } from '../events/sale.js'
import {
  clampSelection,
  holdErrorInfo,
  MAX_TICKETS_PER_ORDER,
  maxQuantity,
  selectionAmount,
  selectionCount,
  selectionItems,
} from '../orders/order.js'
import { formatVnd } from '../utils/money.js'

// Danh sách hạng vé trên trang chi tiết sự kiện.
// mode: 'view'  → chỉ xem (nhà tổ chức, admin)
//       'guest' → khách chưa đăng nhập: có nút mời đăng nhập
//       'buyer' → người mua: chọn số lượng rồi giữ vé
// `notice` thay cho phần chọn vé, ví dụ khi người mua đang có đơn giữ chỗ.
export default function TicketPicker({ ticketTypes, mode = 'view', onSubmit, onLogin, submitting = false, error, notice }) {
  const [quantities, setQuantities] = useState({})

  // Số vé còn lại có thể vừa được tải lại; lựa chọn cũ được ép về mức còn đặt được.
  const selection = clampSelection(ticketTypes, quantities)
  const count = selectionCount(selection)
  const anyBuyable = ticketTypes.some((ticketType) => saleStateInfo(ticketType).canBuy)
  const picking = mode === 'buyer' && !notice && anyBuyable
  const errorInfo = error ? holdErrorInfo(error) : null

  return (
    <Card title="Hạng vé">
      {ticketTypes.length === 0 ? (
        <Typography.Text type="secondary">Sự kiện chưa có hạng vé nào.</Typography.Text>
      ) : (
        <Flex vertical gap="middle">
          {notice}
          {errorInfo && !notice && (
            <Alert type={errorInfo.type} showIcon title={errorInfo.title} description={errorInfo.description} />
          )}

          {ticketTypes.map((ticketType) => {
            const state = saleStateInfo(ticketType)
            return (
              <Flex key={ticketType.id} justify="space-between" align="center" gap="middle" wrap>
                <div>
                  <Typography.Text strong>{ticketType.name}</Typography.Text>
                  <br />
                  <Typography.Text>{formatVnd(ticketType.price)}</Typography.Text>
                </div>
                <Flex align="center" gap="middle">
                  <Tag color={state.color} style={{ marginInlineEnd: 0 }}>
                    {state.text}
                  </Tag>
                  {picking && state.canBuy && (
                    <InputNumber
                      aria-label={`Số lượng vé ${ticketType.name}`}
                      min={0}
                      max={maxQuantity(ticketType, selection)}
                      precision={0}
                      value={selection[ticketType.id] ?? 0}
                      disabled={submitting}
                      onChange={(value) => setQuantities({ ...selection, [ticketType.id]: value ?? 0 })}
                      style={{ width: 88 }}
                    />
                  )}
                </Flex>
              </Flex>
            )
          })}

          {picking && (
            <>
              <Divider style={{ margin: 0 }} />
              <Flex justify="space-between" align="center" gap="middle" wrap>
                <div>
                  <Typography.Text strong>
                    Tổng cộng: {count} vé · {formatVnd(selectionAmount(ticketTypes, selection))}
                  </Typography.Text>
                  <br />
                  <Typography.Text type="secondary">
                    Vé được giữ 10 phút để bạn thanh toán. Mỗi đơn tối đa {MAX_TICKETS_PER_ORDER} vé.
                  </Typography.Text>
                </div>
                <Button
                  type="primary"
                  size="large"
                  disabled={count === 0}
                  loading={submitting}
                  onClick={() => onSubmit(selectionItems(selection))}
                >
                  Giữ vé
                </Button>
              </Flex>
            </>
          )}

          {mode === 'guest' && anyBuyable && (
            <>
              <Divider style={{ margin: 0 }} />
              <Flex justify="flex-end">
                <Button type="primary" size="large" onClick={onLogin}>
                  Đăng nhập để đặt vé
                </Button>
              </Flex>
            </>
          )}
        </Flex>
      )}
    </Card>
  )
}

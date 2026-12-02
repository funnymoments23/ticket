import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, DatePicker, Empty, Form, Input, InputNumber, Modal, Popconfirm, Space, Table, Typography } from 'antd'
import dayjs from 'dayjs'
import {
  createTicketType,
  deleteTicketType,
  organizerEventKeys,
  updateTicketType,
} from '../../api/organizer-events.js'
import { ticketTypeRules } from '../../events/status.js'
import { DATE_TIME_FORMAT, formatDateTime } from '../../utils/datetime.js'
import { applyServerErrors } from '../../utils/form-errors.js'
import { formatVnd, groupThousands, parseDigits } from '../../utils/money.js'

const MIN_PRICE = 10_000

function saleWindowText({ saleStartAt, saleEndAt }) {
  if (!saleStartAt && !saleEndAt) return 'Từ khi được duyệt đến khi sự kiện bắt đầu'
  const from = saleStartAt ? `Từ ${formatDateTime(saleStartAt)}` : 'Từ khi được duyệt'
  const to = saleEndAt ? `đến ${formatDateTime(saleEndAt)}` : 'đến khi sự kiện bắt đầu'
  return `${from} ${to}`
}

function toFormValues(ticketType) {
  return {
    name: ticketType.name,
    price: ticketType.price,
    quantityTotal: ticketType.quantityTotal,
    saleStartAt: ticketType.saleStartAt ? dayjs(ticketType.saleStartAt) : null,
    saleEndAt: ticketType.saleEndAt ? dayjs(ticketType.saleEndAt) : null,
  }
}

function toApiInput(values, editable) {
  const input = {
    name: values.name,
    price: values.price,
    quantityTotal: values.quantityTotal,
    saleStartAt: values.saleStartAt ? values.saleStartAt.startOf('minute').toISOString() : null,
    saleEndAt: values.saleEndAt ? values.saleEndAt.startOf('minute').toISOString() : null,
  }
  return Object.fromEntries(Object.entries(input).filter(([field]) => editable.includes(field)))
}

// Form thêm hoặc sửa một hạng vé. `ticketType` là null khi thêm mới.
function TicketTypeForm({ event, ticketType, editable, onDone }) {
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [formError, setFormError] = useState(null)
  const isNew = ticketType === null
  const locked = (field) => !editable.includes(field)

  const save = useMutation({
    mutationFn: (values) => {
      const input = toApiInput(values, editable)
      return isNew ? createTicketType(event.id, input) : updateTicketType(ticketType.id, input)
    },
    onMutate: () => setFormError(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: organizerEventKeys.detail(event.id) })
      message.success(isNew ? 'Đã thêm hạng vé.' : 'Đã lưu hạng vé.')
      onDone()
    },
    onError: (error) => {
      if (!applyServerErrors(form, error)) setFormError(error.message)
    },
  })

  return (
    <Form
      form={form}
      layout="vertical"
      requiredMark={false}
      initialValues={ticketType ? toFormValues(ticketType) : undefined}
      onFinish={save.mutate}
      disabled={save.isPending}
    >
      {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 16 }} />}

      <Form.Item
        name="name"
        label="Tên hạng vé"
        rules={[
          { required: true, whitespace: true, message: 'Vui lòng nhập tên hạng vé.' },
          { max: 100, message: 'Tên hạng vé tối đa 100 ký tự.' },
        ]}
      >
        <Input placeholder="Ví dụ: VIP, Thường, Early bird" disabled={locked('name')} autoFocus={isNew} />
      </Form.Item>

      <Form.Item
        name="price"
        label="Giá vé"
        rules={[
          { required: true, message: 'Vui lòng nhập giá vé.' },
          { type: 'integer', min: MIN_PRICE, message: 'Giá vé tối thiểu 10.000đ.' },
        ]}
      >
        <InputNumber
          min={0}
          step={10_000}
          precision={0}
          suffix="₫"
          formatter={groupThousands}
          parser={parseDigits}
          disabled={locked('price')}
          style={{ width: '100%' }}
        />
      </Form.Item>

      <Form.Item
        name="quantityTotal"
        label="Số lượng vé"
        extra={
          ticketType && locked('price')
            ? `Sự kiện đã được duyệt nên chỉ tăng được số lượng (hiện có ${ticketType.quantityTotal} vé).`
            : undefined
        }
        rules={[
          { required: true, message: 'Vui lòng nhập số lượng vé.' },
          { type: 'integer', min: 1, max: 100_000, message: 'Số lượng vé từ 1 đến 100.000.' },
        ]}
      >
        <InputNumber
          min={ticketType && locked('price') ? ticketType.quantityTotal : 1}
          precision={0}
          formatter={groupThousands}
          parser={parseDigits}
          disabled={locked('quantityTotal')}
          style={{ width: '100%' }}
        />
      </Form.Item>

      <Form.Item
        name="saleStartAt"
        label="Mở bán từ (không bắt buộc)"
        extra="Bỏ trống: mở bán ngay khi sự kiện được duyệt."
      >
        <DatePicker showTime={{ format: 'HH:mm' }} format={DATE_TIME_FORMAT} disabled={locked('saleStartAt')} style={{ width: '100%' }} />
      </Form.Item>

      <Form.Item
        name="saleEndAt"
        label="Đóng bán lúc (không bắt buộc)"
        extra="Bỏ trống: bán đến khi sự kiện bắt đầu."
        dependencies={['saleStartAt']}
        rules={[
          ({ getFieldValue }) => ({
            validator: (_, value) => {
              const start = getFieldValue('saleStartAt')
              return !value || !start || value.isAfter(start)
                ? Promise.resolve()
                : Promise.reject(new Error('Thời gian đóng bán phải sau thời gian mở bán.'))
            },
          }),
        ]}
      >
        <DatePicker showTime={{ format: 'HH:mm' }} format={DATE_TIME_FORMAT} disabled={locked('saleEndAt')} style={{ width: '100%' }} />
      </Form.Item>

      <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
        <Space>
          <Button onClick={onDone}>Huỷ</Button>
          <Button type="primary" htmlType="submit" loading={save.isPending}>
            {isNew ? 'Thêm hạng vé' : 'Lưu'}
          </Button>
        </Space>
      </Form.Item>
    </Form>
  )
}

export default function TicketTypeEditor({ event }) {
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  // undefined: đóng; null: đang thêm mới; object: đang sửa hạng vé đó.
  const [editing, setEditing] = useState(undefined)
  const rules = ticketTypeRules(event.status)
  const ticketTypes = event.ticketTypes ?? []

  const remove = useMutation({
    mutationFn: (ticketType) => deleteTicketType(ticketType.id),
    onSuccess: () => message.success('Đã xoá hạng vé.'),
    onError: (error) => message.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: organizerEventKeys.detail(event.id) }),
  })

  const columns = [
    { title: 'Hạng vé', dataIndex: 'name', key: 'name' },
    { title: 'Giá', dataIndex: 'price', key: 'price', align: 'right', render: formatVnd },
    { title: 'Số lượng', dataIndex: 'quantityTotal', key: 'quantityTotal', align: 'right', render: groupThousands },
    { title: 'Còn lại', dataIndex: 'available', key: 'available', align: 'right', render: groupThousands },
    { title: 'Thời gian bán', key: 'sale', render: (_, ticketType) => saleWindowText(ticketType) },
  ]

  if (rules.editable.length > 0) {
    columns.push({
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, ticketType) => (
        <Space>
          <Button size="small" onClick={() => setEditing(ticketType)}>
            Sửa
          </Button>
          {rules.canDelete && (
            <Popconfirm
              title={`Xoá hạng vé "${ticketType.name}"?`}
              okText="Xoá"
              cancelText="Giữ lại"
              okButtonProps={{ danger: true }}
              onConfirm={() => remove.mutate(ticketType)}
            >
              <Button size="small" danger loading={remove.isPending && remove.variables?.id === ticketType.id}>
                Xoá
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    })
  }

  const addButton = rules.canAdd && (
    <Button type={ticketTypes.length === 0 ? 'primary' : 'default'} onClick={() => setEditing(null)}>
      Thêm hạng vé
    </Button>
  )

  return (
    <Card title="Hạng vé" extra={ticketTypes.length > 0 && addButton}>
      {ticketTypes.length === 0 ? (
        <Empty
          description={
            rules.canAdd
              ? 'Chưa có hạng vé nào. Sự kiện cần ít nhất một hạng vé trước khi gửi duyệt.'
              : 'Sự kiện chưa có hạng vé nào.'
          }
        >
          {addButton}
        </Empty>
      ) : (
        <>
          <Table rowKey="id" columns={columns} dataSource={ticketTypes} pagination={false} scroll={{ x: 'max-content' }} />
          {event.status === 'APPROVED' && (
            <Typography.Paragraph type="secondary" style={{ margin: '12px 0 0' }}>
              Sự kiện đã được duyệt nên chỉ còn tăng được số lượng vé.
            </Typography.Paragraph>
          )}
        </>
      )}

      <Modal
        title={editing ? `Sửa hạng vé "${editing.name}"` : 'Thêm hạng vé'}
        open={editing !== undefined}
        onCancel={() => setEditing(undefined)}
        footer={null}
        destroyOnHidden
      >
        {editing !== undefined && (
          <TicketTypeForm
            key={editing?.id ?? 'new'}
            event={event}
            ticketType={editing}
            editable={rules.editable}
            onDone={() => setEditing(undefined)}
          />
        )}
      </Modal>
    </Card>
  )
}

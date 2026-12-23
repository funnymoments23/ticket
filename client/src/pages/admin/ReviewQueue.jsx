import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Drawer, Empty, Flex, Form, Input, Modal, Popconfirm, Segmented, Space, Table, Typography } from 'antd'
import { adminEventKeys, approveEvent, listReviewEvents, rejectEvent } from '../../api/admin-events.js'
import { formatDateTimeRange } from '../../utils/datetime.js'
import { applyServerErrors } from '../../utils/form-errors.js'
import { formatVnd } from '../../utils/money.js'
import EventReviewDetail from './EventReviewDetail.jsx'

const filters = [
  { value: 'PENDING_REVIEW', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
]

const emptyTexts = {
  PENDING_REVIEW: 'Không có sự kiện nào đang chờ duyệt.',
  APPROVED: 'Chưa có sự kiện nào được duyệt.',
  REJECTED: 'Chưa có sự kiện nào bị từ chối.',
}

function priceRange(ticketTypes) {
  if (ticketTypes.length === 0) return 'Chưa có hạng vé'
  const prices = ticketTypes.map((type) => type.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? formatVnd(min) : `${formatVnd(min)} – ${formatVnd(max)}`
}

function RejectForm({ event, onDone }) {
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [formError, setFormError] = useState(null)

  const reject = useMutation({
    mutationFn: ({ reason }) => rejectEvent(event.id, reason),
    onMutate: () => setFormError(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminEventKeys.all })
      message.success('Đã từ chối sự kiện.')
      onDone()
    },
    onError: (error) => {
      if (!applyServerErrors(form, error)) setFormError(error.message)
    },
  })

  return (
    <Form form={form} layout="vertical" requiredMark={false} onFinish={reject.mutate} disabled={reject.isPending}>
      {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 16 }} />}

      <Form.Item
        name="reason"
        label="Lý do từ chối"
        extra="Nhà tổ chức sẽ đọc được lý do này để sửa và gửi duyệt lại."
        rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do từ chối.' }]}
      >
        <Input.TextArea rows={4} maxLength={500} showCount autoFocus />
      </Form.Item>

      <Form.Item style={{ marginBottom: 0, textAlign: 'right' }}>
        <Space>
          <Button onClick={onDone}>Huỷ</Button>
          <Button type="primary" danger htmlType="submit" loading={reject.isPending}>
            Từ chối sự kiện
          </Button>
        </Space>
      </Form.Item>
    </Form>
  )
}

export default function ReviewQueue() {
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [status, setStatus] = useState('PENDING_REVIEW')
  const [openId, setOpenId] = useState(null)
  const [rejecting, setRejecting] = useState(false)

  const { data: events, isPending, error, refetch } = useQuery({
    queryKey: adminEventKeys.list(status),
    queryFn: () => listReviewEvents(status),
  })

  // Sự kiện đang mở lấy từ danh sách mới nhất; khi nó rời danh sách (vừa duyệt xong) thì ngăn kéo tự đóng.
  const opened = events?.find((event) => event.id === openId) ?? null

  function closeDrawer() {
    setOpenId(null)
    setRejecting(false)
  }

  const approve = useMutation({
    mutationFn: (event) => approveEvent(event.id),
    onSuccess: () => {
      message.success('Đã duyệt sự kiện.')
      closeDrawer()
    },
    onError: (err) => message.error(err.message),
    // Dù thành công hay lỗi (ví dụ admin khác vừa xử lý) đều tải lại để danh sách đúng với thực tế.
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminEventKeys.all }),
  })

  const columns = [
    {
      title: 'Sự kiện',
      key: 'title',
      render: (_, event) => (
        <>
          <Typography.Text strong>{event.title}</Typography.Text>
          <br />
          <Typography.Text type="secondary">{event.venue}</Typography.Text>
        </>
      ),
    },
    {
      title: 'Nhà tổ chức',
      key: 'organizer',
      render: (_, event) => event.organizer.organizationName ?? event.organizer.fullName,
    },
    { title: 'Thời gian', key: 'time', render: (_, event) => formatDateTimeRange(event.startAt, event.endAt) },
    { title: 'Giá vé', key: 'price', render: (_, event) => priceRange(event.ticketTypes) },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, event) => (
        <Button size="small" type={status === 'PENDING_REVIEW' ? 'primary' : 'default'} onClick={() => setOpenId(event.id)}>
          {status === 'PENDING_REVIEW' ? 'Xem và duyệt' : 'Xem'}
        </Button>
      ),
    },
  ]

  return (
    <>
      <Flex justify="space-between" align="center" wrap gap="small" style={{ marginBottom: 16 }}>
        <Typography.Title level={2} style={{ margin: 0 }}>
          Duyệt sự kiện
        </Typography.Title>
        <Segmented
          options={filters}
          value={status}
          onChange={(value) => {
            setStatus(value)
            closeDrawer()
          }}
        />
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
          locale={{ emptyText: isPending ? 'Đang tải danh sách sự kiện...' : <Empty description={emptyTexts[status]} /> }}
        />
      )}

      <Drawer
        title={opened?.title}
        open={opened !== null}
        onClose={closeDrawer}
        size="large"
        footer={
          opened?.status === 'PENDING_REVIEW' && (
            <Flex justify="end" gap="small">
              <Button danger onClick={() => setRejecting(true)} disabled={approve.isPending}>
                Từ chối
              </Button>
              <Popconfirm
                title="Duyệt sự kiện này?"
                description="Sự kiện sẽ hiện công khai và bắt đầu bán vé."
                okText="Duyệt"
                cancelText="Chưa"
                onConfirm={() => approve.mutate(opened)}
              >
                <Button type="primary" loading={approve.isPending}>
                  Duyệt
                </Button>
              </Popconfirm>
            </Flex>
          )
        }
      >
        {opened && <EventReviewDetail event={opened} />}
      </Drawer>

      <Modal
        title={opened ? `Từ chối "${opened.title}"` : ''}
        open={rejecting && opened !== null}
        onCancel={() => setRejecting(false)}
        footer={null}
        destroyOnHidden
      >
        {opened && <RejectForm key={opened.id} event={opened} onDone={closeDrawer} />}
      </Modal>
    </>
  )
}

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, DatePicker, Flex, Form, Image, Input, Popconfirm, Result, Space, Tag, Typography, Upload } from 'antd'
import dayjs from 'dayjs'
import { Link, useNavigate, useParams } from 'react-router'
import {
  createOrganizerEvent,
  getOrganizerEvent,
  organizerEventKeys,
  submitOrganizerEvent,
  updateOrganizerEvent,
  uploadEventBanner,
} from '../../api/organizer-events.js'
import { paths } from '../../auth/access.js'
import PageSpin from '../../components/PageSpin.jsx'
import { canEditBanner, canSubmit, editableFields, eventStatus, submitBlocker } from '../../events/status.js'
import { DATE_TIME_FORMAT } from '../../utils/datetime.js'
import { applyServerErrors } from '../../utils/form-errors.js'
import TicketTypeEditor from './TicketTypeEditor.jsx'

const BANNER_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const BANNER_MAX_BYTES = 2 * 1024 * 1024

const statusNotes = {
  DRAFT: { type: 'info', title: 'Sự kiện đang là bản nháp, chỉ bạn nhìn thấy.' },
  PENDING_REVIEW: { type: 'warning', title: 'Sự kiện đang chờ duyệt nên chưa sửa được.' },
  APPROVED: { type: 'success', title: 'Sự kiện đã được duyệt. Bạn chỉ còn sửa được mô tả và ảnh bìa.' },
  REJECTED: { type: 'error', title: 'Sự kiện bị từ chối. Hãy sửa theo góp ý rồi gửi duyệt lại.' },
}

// Form gộp hai ô thời gian thành một ô chọn khoảng; máy chủ gọi chúng là startAt và endAt.
function toFormValues(event) {
  return {
    title: event.title,
    venue: event.venue,
    description: event.description,
    time: [dayjs(event.startAt), dayjs(event.endAt)],
  }
}

function toApiInput({ title, venue, description, time }, allowed) {
  const input = {
    title,
    venue,
    description,
    startAt: time?.[0]?.startOf('minute').toISOString(),
    endAt: time?.[1]?.startOf('minute').toISOString(),
  }
  return Object.fromEntries(Object.entries(input).filter(([field]) => allowed.includes(field)))
}

// Lỗi của startAt và endAt được hiện chung tại ô chọn khoảng thời gian.
function withTimeErrors(error) {
  const details = (error.details ?? []).map((detail) =>
    detail.field === 'startAt' || detail.field === 'endAt' ? { ...detail, field: 'time' } : detail,
  )
  return { ...error, details }
}

// Mỗi sự kiện (và form tạo mới) có một bản form riêng: đổi địa chỉ thì dựng lại từ đầu,
// không mang dữ liệu đang nhập của sự kiện này sang sự kiện khác.
export default function EventFormPage() {
  const { id } = useParams()
  return <EventForm key={id ?? 'new'} id={id} />
}

function EventForm({ id }) {
  const isNew = id === undefined
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [formError, setFormError] = useState(null)
  // Có thay đổi chưa lưu: chặn gửi duyệt để admin không duyệt nhầm bản cũ.
  const [dirty, setDirty] = useState(false)

  const { data: event, isPending, error: loadError, refetch } = useQuery({
    queryKey: organizerEventKeys.detail(id),
    queryFn: () => getOrganizerEvent(id),
    enabled: !isNew,
  })

  function remember(saved) {
    queryClient.setQueryData(organizerEventKeys.detail(saved.id), saved)
    queryClient.invalidateQueries({ queryKey: organizerEventKeys.all, exact: true })
  }

  const allowed = editableFields(event?.status)

  const save = useMutation({
    mutationFn: (values) => {
      const input = toApiInput(values, allowed)
      return isNew ? createOrganizerEvent(input) : updateOrganizerEvent(id, input)
    },
    onMutate: () => setFormError(null),
    onSuccess: (saved) => {
      remember(saved)
      setDirty(false)
      if (isNew) {
        message.success('Đã tạo sự kiện nháp. Bạn có thể thêm ảnh bìa ngay bên dưới.')
        navigate(paths.organizerEvent(saved.id), { replace: true })
      } else {
        message.success('Đã lưu thay đổi.')
      }
    },
    onError: (error) => {
      if (!applyServerErrors(form, withTimeErrors(error))) setFormError(error.message)
    },
  })

  const submit = useMutation({
    mutationFn: () => submitOrganizerEvent(id),
    onSuccess: (saved) => {
      remember(saved)
      message.success('Đã gửi duyệt. Bạn sẽ thấy kết quả ngay trên trang này.')
    },
    onError: (error) => message.error(error.message),
  })

  const banner = useMutation({
    mutationFn: (file) => uploadEventBanner(id, file),
    onSuccess: (saved) => {
      remember(saved)
      message.success('Đã cập nhật ảnh bìa.')
    },
    onError: (error) => message.error(error.message),
  })

  function handleBannerPicked(file) {
    if (!BANNER_TYPES.includes(file.type)) {
      message.error('Ảnh bìa phải là file JPG, PNG hoặc WebP.')
    } else if (file.size > BANNER_MAX_BYTES) {
      message.error('Ảnh bìa tối đa 2MB.')
    } else {
      banner.mutate(file)
    }
    // Trả false để Ant Design không tự gửi file; việc gửi do mutation ở trên đảm nhận.
    return false
  }

  if (!isNew && isPending) return <PageSpin />

  if (loadError) {
    const missing = loadError.status === 404
    return (
      <Result
        status={missing ? '404' : 'error'}
        title={missing ? 'Không tìm thấy sự kiện' : 'Không tải được sự kiện'}
        subTitle={missing ? 'Sự kiện này không tồn tại hoặc không thuộc về bạn.' : loadError.message}
        extra={
          <Space>
            {!missing && (
              <Button type="primary" onClick={() => refetch()}>
                Thử lại
              </Button>
            )}
            <Button type={missing ? 'primary' : 'default'} onClick={() => navigate(paths.organizerEvents)}>
              Về danh sách sự kiện
            </Button>
          </Space>
        }
      />
    )
  }

  const submitBlockedBy =
    event && canSubmit(event.status)
      ? (dirty ? 'Bạn có thay đổi chưa lưu. Hãy lưu trước khi gửi duyệt.' : submitBlocker(event))
      : null

  const note = event && statusNotes[event.status]
  const locked = (field) => !allowed.includes(field)
  const nothingEditable = allowed.length === 0

  return (
    <Flex vertical gap="middle" style={{ maxWidth: 760 }}>
      <div>
        <Link to={paths.organizerEvents}>← Sự kiện của tôi</Link>
        <Flex align="center" gap="small" wrap>
          <Typography.Title level={2} style={{ margin: '8px 0' }}>
            {isNew ? 'Tạo sự kiện' : event.title}
          </Typography.Title>
          {event && <Tag color={eventStatus(event.status).color}>{eventStatus(event.status).label}</Tag>}
        </Flex>
      </div>

      {note && (
        <Alert
          type={note.type}
          showIcon
          title={note.title}
          description={event.status === 'REJECTED' && event.rejectReason ? `Lý do: ${event.rejectReason}` : undefined}
          action={
            <Space>
              <Link to={paths.organizerEventDashboard(event.id)}>Tổng quan</Link>
              {event.status === 'APPROVED' && (
                <>
                  <Link to={paths.organizerEventCheckIn(event.id)}>Check-in</Link>
                  <Link to={paths.event(event.id)}>Xem trang công khai</Link>
                </>
              )}
            </Space>
          }
        />
      )}

      <Card title="Thông tin sự kiện">
        {formError && <Alert type="error" showIcon title={formError} style={{ marginBottom: 16 }} />}

        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={event ? toFormValues(event) : undefined}
          onFinish={save.mutate}
          onValuesChange={() => setDirty(true)}
          disabled={save.isPending}
        >
          <Form.Item
            name="title"
            label="Tên sự kiện"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập tên sự kiện.' },
              { max: 150, message: 'Tên sự kiện tối đa 150 ký tự.' },
            ]}
          >
            <Input disabled={locked('title')} />
          </Form.Item>

          <Form.Item
            name="venue"
            label="Địa điểm"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập địa điểm.' },
              { max: 200, message: 'Địa điểm tối đa 200 ký tự.' },
            ]}
          >
            <Input disabled={locked('venue')} />
          </Form.Item>

          <Form.Item
            name="time"
            label="Thời gian diễn ra"
            rules={[{ required: true, message: 'Vui lòng chọn thời gian bắt đầu và kết thúc.' }]}
          >
            <DatePicker.RangePicker
              showTime={{ format: 'HH:mm' }}
              format={DATE_TIME_FORMAT}
              placeholder={['Bắt đầu', 'Kết thúc']}
              disabledDate={(date) => date.isBefore(dayjs(), 'day')}
              disabled={locked('startAt')}
              style={{ width: '100%' }}
            />
          </Form.Item>

          <Form.Item
            name="description"
            label="Mô tả"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập mô tả.' }]}
          >
            <Input.TextArea rows={8} maxLength={5000} showCount disabled={locked('description')} />
          </Form.Item>

          {!nothingEditable && (
            <Form.Item style={{ marginBottom: 0 }}>
              <Space>
                <Button type="primary" htmlType="submit" loading={save.isPending}>
                  {isNew ? 'Tạo sự kiện nháp' : 'Lưu thay đổi'}
                </Button>
                {isNew && <Button onClick={() => navigate(paths.organizerEvents)}>Huỷ</Button>}
              </Space>
            </Form.Item>
          )}
        </Form>
      </Card>

      {event && <TicketTypeEditor event={event} />}

      {event && (
        <Card title="Ảnh bìa">
          <Flex vertical gap="middle" align="start">
            {event.bannerUrl ? (
              <Image
                src={event.bannerUrl}
                alt={`Ảnh bìa của ${event.title}`}
                style={{ maxWidth: '100%', maxHeight: 320, objectFit: 'cover', borderRadius: 8 }}
              />
            ) : (
              <Typography.Text type="secondary">Sự kiện chưa có ảnh bìa.</Typography.Text>
            )}

            {canEditBanner(event.status) && (
              <>
                <Upload
                  accept={BANNER_TYPES.join(',')}
                  showUploadList={false}
                  beforeUpload={handleBannerPicked}
                  disabled={banner.isPending}
                >
                  <Button loading={banner.isPending}>{event.bannerUrl ? 'Đổi ảnh bìa' : 'Tải ảnh bìa lên'}</Button>
                </Upload>
                <Typography.Text type="secondary">JPG, PNG hoặc WebP, tối đa 2MB.</Typography.Text>
              </>
            )}
          </Flex>
        </Card>
      )}

      {event && canSubmit(event.status) && (
        <Card title="Gửi duyệt">
          <Flex vertical gap="middle" align="start">
            <Typography.Text>
              Sau khi được quản trị viên duyệt, sự kiện sẽ hiện công khai và bắt đầu bán vé. Trong lúc chờ duyệt bạn
              không sửa được sự kiện; sau khi duyệt chỉ còn sửa được mô tả, ảnh bìa và tăng số lượng vé.
            </Typography.Text>

            {submitBlockedBy && <Alert type="warning" showIcon title={submitBlockedBy} />}

            <Popconfirm
              title="Gửi sự kiện này đi duyệt?"
              description="Bạn sẽ không sửa được cho tới khi có kết quả."
              okText="Gửi duyệt"
              cancelText="Chưa"
              disabled={Boolean(submitBlockedBy)}
              onConfirm={() => submit.mutate()}
            >
              <Button type="primary" disabled={Boolean(submitBlockedBy)} loading={submit.isPending}>
                {event.status === 'REJECTED' ? 'Gửi duyệt lại' : 'Gửi duyệt'}
              </Button>
            </Popconfirm>
          </Flex>
        </Card>
      )}
    </Flex>
  )
}

import { Flex, Typography } from 'antd'
import { formatDateTimeRange } from '../utils/datetime.js'
import EventBanner from './EventBanner.jsx'
import TicketPicker from './TicketPicker.jsx'

// Nội dung trang chi tiết sự kiện công khai. Tách khỏi phần tải dữ liệu để kiểm thử được.
// `picker` là các thuộc tính chuyển tiếp cho TicketPicker (chế độ đặt vé, hàm xử lý); bỏ trống thì chỉ xem.
export default function EventInfo({ event, picker }) {
  return (
    <Flex vertical gap="large">
      <EventBanner src={event.bannerUrl} alt={`Ảnh bìa của ${event.title}`} height={320} rounded />

      <div>
        <Typography.Title level={2} style={{ marginTop: 0 }}>
          {event.title}
        </Typography.Title>
        <Typography.Paragraph style={{ marginBottom: 4 }}>
          <Typography.Text strong>Thời gian: </Typography.Text>
          {formatDateTimeRange(event.startAt, event.endAt)}
        </Typography.Paragraph>
        <Typography.Paragraph style={{ marginBottom: 4 }}>
          <Typography.Text strong>Địa điểm: </Typography.Text>
          {event.venue}
        </Typography.Paragraph>
        <Typography.Paragraph style={{ marginBottom: 0 }}>
          <Typography.Text strong>Nhà tổ chức: </Typography.Text>
          {event.organizerName}
        </Typography.Paragraph>
      </div>

      <TicketPicker ticketTypes={event.ticketTypes} {...picker} />

      <div>
        <Typography.Title level={4}>Giới thiệu</Typography.Title>
        {/* Mô tả là văn bản thuần do nhà tổ chức nhập; chỉ giữ xuống dòng, không dựng thành HTML. */}
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{event.description}</Typography.Paragraph>
      </div>
    </Flex>
  )
}

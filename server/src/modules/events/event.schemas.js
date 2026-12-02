import { z } from 'zod';

function text(label, max) {
  return z
    .string({ error: `Vui lòng nhập ${label}.` })
    .trim()
    .min(1, { error: `Vui lòng nhập ${label}.` })
    .max(max, { error: `Phần ${label} tối đa ${max} ký tự.` });
}

// Thời điểm theo ISO 8601 có múi giờ, ví dụ 2026-12-24T19:00:00+07:00.
function dateTime(label) {
  return z
    .string({ error: `Vui lòng chọn ${label}.` })
    .pipe(z.iso.datetime({ offset: true, error: `Thời gian ${label} không hợp lệ.` }))
    .transform((value) => new Date(value));
}

const fields = {
  title: text('tên sự kiện', 150),
  description: text('mô tả', 5000),
  venue: text('địa điểm', 200),
  startAt: dateTime('bắt đầu'),
  endAt: dateTime('kết thúc'),
};

// z.object bỏ mọi trường không khai báo, nên trình duyệt không tự đặt được
// status, organizerId hay bannerUrl.
export const createEventSchema = z.object(fields);

export const updateEventSchema = z.object(fields).partial();

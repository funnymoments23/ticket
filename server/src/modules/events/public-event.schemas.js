import { z } from 'zod';

export const DEFAULT_PAGE_SIZE = 12;
const MAX_PAGE_SIZE = 50;

// Tham số trên đường dẫn luôn là chuỗi; chỉ nhận chuỗi toàn chữ số rồi mới đổi thành số.
function positiveInt(label, { max, fallback }) {
  return z
    .string()
    .regex(/^\d{1,6}$/, { error: `${label} không hợp lệ.` })
    .transform(Number)
    .pipe(z.int().min(1, { error: `${label} không hợp lệ.` }).max(max, { error: `${label} tối đa ${max}.` }))
    .default(fallback);
}

function optionalDateTime(label) {
  return z
    .string()
    .pipe(z.iso.datetime({ offset: true, error: `Ngày ${label} không hợp lệ.` }))
    .transform((value) => new Date(value))
    .optional();
}

export const listEventsSchema = z.object({
  q: z.string().trim().max(100, { error: 'Từ khoá tìm kiếm tối đa 100 ký tự.' }).optional(),
  from: optionalDateTime('bắt đầu'),
  to: optionalDateTime('kết thúc'),
  page: positiveInt('Số trang', { max: 100_000, fallback: 1 }),
  pageSize: positiveInt('Cỡ trang', { max: MAX_PAGE_SIZE, fallback: DEFAULT_PAGE_SIZE }),
});

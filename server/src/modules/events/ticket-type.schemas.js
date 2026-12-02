import { z } from 'zod';

export const MIN_PRICE = 10_000;
const MAX_PRICE = 100_000_000;
const MAX_QUANTITY = 100_000;

// Thời điểm mở hoặc đóng bán: chuỗi ISO 8601 có múi giờ, hoặc null để bỏ trống.
function optionalDateTime(label) {
  return z
    .string({ error: `Thời gian ${label} không hợp lệ.` })
    .pipe(z.iso.datetime({ offset: true, error: `Thời gian ${label} không hợp lệ.` }))
    .transform((value) => new Date(value))
    .nullable()
    .optional();
}

const fields = {
  name: z
    .string({ error: 'Vui lòng nhập tên hạng vé.' })
    .trim()
    .min(1, { error: 'Vui lòng nhập tên hạng vé.' })
    .max(100, { error: 'Tên hạng vé tối đa 100 ký tự.' }),
  // Giá là số nguyên VND. Không nhận chuỗi để tránh hiểu nhầm "150.000" thành 150.
  price: z
    .int({ error: 'Giá vé phải là số nguyên (VND).' })
    .min(MIN_PRICE, { error: 'Giá vé tối thiểu 10.000đ.' })
    .max(MAX_PRICE, { error: 'Giá vé tối đa 100.000.000đ.' }),
  quantityTotal: z
    .int({ error: 'Số lượng vé phải là số nguyên.' })
    .min(1, { error: 'Số lượng vé phải lớn hơn 0.' })
    .max(MAX_QUANTITY, { error: 'Số lượng vé tối đa 100.000.' }),
  saleStartAt: optionalDateTime('mở bán'),
  saleEndAt: optionalDateTime('đóng bán'),
};

// z.object bỏ mọi trường không khai báo, nên trình duyệt không tự đặt được
// available hay eventId.
export const createTicketTypeSchema = z.object(fields);

export const updateTicketTypeSchema = z.object(fields).partial();

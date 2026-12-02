import { z } from 'zod';

// Giả định 6 của spec: mỗi đơn tối đa 10 vé.
export const MAX_TICKETS_PER_ORDER = 10;

const id = (message) => z.int({ error: message }).min(1, { error: message }).max(2_147_483_647, { error: message });

const itemSchema = z.object({
  ticketTypeId: id('Hạng vé không hợp lệ.'),
  quantity: z
    .int({ error: 'Số lượng vé phải là số nguyên.' })
    .min(1, { error: 'Số lượng vé phải lớn hơn 0.' })
    .max(MAX_TICKETS_PER_ORDER, { error: `Mỗi đơn tối đa ${MAX_TICKETS_PER_ORDER} vé.` }),
});

export const createOrderSchema = z.object({
  eventId: id('Sự kiện không hợp lệ.'),
  items: z
    .array(itemSchema, { error: 'Vui lòng chọn ít nhất một hạng vé.' })
    .min(1, { error: 'Vui lòng chọn ít nhất một hạng vé.' })
    .max(MAX_TICKETS_PER_ORDER, { error: `Mỗi đơn tối đa ${MAX_TICKETS_PER_ORDER} vé.` })
    .refine((items) => new Set(items.map((item) => item.ticketTypeId)).size === items.length, {
      error: 'Mỗi hạng vé chỉ được xuất hiện một lần trong đơn.',
    })
    .refine((items) => items.reduce((sum, item) => sum + item.quantity, 0) <= MAX_TICKETS_PER_ORDER, {
      error: `Mỗi đơn tối đa ${MAX_TICKETS_PER_ORDER} vé.`,
    }),
});

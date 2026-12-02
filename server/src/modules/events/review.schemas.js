import { z } from 'zod';

// Admin không xem được bản nháp: sự kiện chưa gửi duyệt là việc riêng của nhà tổ chức.
export const reviewListSchema = z.object({
  status: z
    .enum(['PENDING_REVIEW', 'APPROVED', 'REJECTED'], { error: 'Trạng thái lọc không hợp lệ.' })
    .default('PENDING_REVIEW'),
});

export const rejectSchema = z.object({
  reason: z
    .string({ error: 'Vui lòng nhập lý do từ chối.' })
    .trim()
    .min(1, { error: 'Vui lòng nhập lý do từ chối.' })
    .max(500, { error: 'Lý do từ chối tối đa 500 ký tự.' }),
});

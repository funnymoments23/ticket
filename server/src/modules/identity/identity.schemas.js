import { z } from 'zod';

const email = z
  .string({ error: 'Vui lòng nhập email.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Email không hợp lệ.' }));

export const registerSchema = z
  .object({
    email,
    // bcrypt chỉ dùng 72 byte đầu của mật khẩu nên chặn độ dài ở đó.
    password: z
      .string({ error: 'Vui lòng nhập mật khẩu.' })
      .min(8, { error: 'Mật khẩu cần ít nhất 8 ký tự.' })
      .max(72, { error: 'Mật khẩu tối đa 72 ký tự.' }),
    fullName: z
      .string({ error: 'Vui lòng nhập họ tên.' })
      .trim()
      .min(1, { error: 'Vui lòng nhập họ tên.' })
      .max(100, { error: 'Họ tên tối đa 100 ký tự.' }),
    // Admin chỉ được tạo bằng lệnh seed, không đăng ký qua API.
    role: z.enum(['BUYER', 'ORGANIZER'], { error: 'Vai trò phải là người mua hoặc nhà tổ chức.' }),
    organizationName: z
      .string({ error: 'Tên tổ chức không hợp lệ.' })
      .trim()
      .max(150, { error: 'Tên tổ chức tối đa 150 ký tự.' })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'ORGANIZER' && !data.organizationName) {
      ctx.addIssue({
        code: 'custom',
        path: ['organizationName'],
        message: 'Nhà tổ chức cần nhập tên tổ chức.',
      });
    }
  });

export const loginSchema = z.object({
  email,
  password: z
    .string({ error: 'Vui lòng nhập mật khẩu.' })
    .min(1, { error: 'Vui lòng nhập mật khẩu.' }),
});

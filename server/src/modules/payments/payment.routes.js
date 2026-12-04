import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './payment.controller.js';

// Không cần đăng nhập: IPN do server VNPay gọi, Return URL do trình duyệt được VNPay chuyển về.
// Cả hai được xác thực bằng chữ ký chứ không bằng phiên đăng nhập.
export const paymentRouter = Router();

paymentRouter.get('/vnpay/ipn', controller.vnpayIpn);
paymentRouter.get('/vnpay/return', controller.vnpayReturn);

// Gắn vào /orders: POST /orders/:id/pay. Đặt ở module payments để orders không phụ thuộc ngược vào payments.
export const orderPaymentRouter = Router();

orderPaymentRouter.post('/:id/pay', requireAuth, requireRole('BUYER'), controller.pay);

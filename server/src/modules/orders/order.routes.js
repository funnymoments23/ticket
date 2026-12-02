import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './order.controller.js';

// Chỉ người mua đặt vé, và mỗi người chỉ thấy đơn của chính mình.
export const orderRouter = Router();

orderRouter.use(requireAuth, requireRole('BUYER'));

orderRouter.post('/', controller.create);
orderRouter.get('/', controller.list);
orderRouter.get('/:id', controller.get);
orderRouter.post('/:id/cancel', controller.cancel);

import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './ticket.controller.js';

// Chỉ người mua xem vé, và mỗi người chỉ thấy vé của chính mình.
export const ticketRouter = Router();

ticketRouter.use(requireAuth, requireRole('BUYER'));

ticketRouter.get('/', controller.list);

import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './check-in.controller.js';

// Nhà tổ chức chỉ check-in được vé của sự kiện do chính mình tạo.
export const checkInRouter = Router();

checkInRouter.use(requireAuth, requireRole('ORGANIZER'));

checkInRouter.post('/:id/check-in', controller.checkIn);

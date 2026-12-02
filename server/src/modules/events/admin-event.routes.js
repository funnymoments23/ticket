import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './admin-event.controller.js';

// Duyệt sự kiện: chỉ dành cho admin.
export const adminEventRouter = Router();

adminEventRouter.use(requireAuth, requireRole('ADMIN'));

adminEventRouter.get('/', controller.list);
adminEventRouter.post('/:id/approve', controller.approve);
adminEventRouter.post('/:id/reject', controller.reject);

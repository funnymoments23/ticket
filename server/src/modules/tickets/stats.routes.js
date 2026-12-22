import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './stats.controller.js';

export const statsRouter = Router();
statsRouter.use(requireAuth, requireRole('ORGANIZER'));
statsRouter.get('/:id/stats', controller.getStats);
statsRouter.get('/:id/orders', controller.listOrders);

import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './organizer-event.controller.js';
import * as ticketTypeController from './ticket-type.controller.js';

// Mọi route ở đây chỉ dành cho nhà tổ chức, và chỉ chạm được sự kiện của chính họ.
export const organizerEventRouter = Router();

organizerEventRouter.use(requireAuth, requireRole('ORGANIZER'));

organizerEventRouter.get('/', controller.list);
organizerEventRouter.post('/', controller.create);
organizerEventRouter.get('/:id', controller.get);
organizerEventRouter.patch('/:id', controller.update);
organizerEventRouter.post('/:id/banner', controller.uploadBanner);
organizerEventRouter.post('/:id/submit', controller.submit);
organizerEventRouter.post('/:id/ticket-types', ticketTypeController.create);

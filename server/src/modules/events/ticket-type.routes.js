import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import * as controller from './ticket-type.controller.js';

// Sửa và xoá theo mã hạng vé. Việc thêm hạng vé nằm dưới /organizer/events/:id/ticket-types
// (xem organizer-event.routes.js).
export const ticketTypeRouter = Router();

ticketTypeRouter.use(requireAuth, requireRole('ORGANIZER'));

ticketTypeRouter.patch('/:id', controller.update);
ticketTypeRouter.delete('/:id', controller.remove);

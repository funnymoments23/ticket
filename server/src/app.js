import cookieParser from 'cookie-parser';
import express from 'express';
import { config } from './config.js';
import { mountApiDocs } from './docs.js';
import { createErrorHandler, notFound } from './middleware/error.js';
import { adminEventRouter } from './modules/events/admin-event.routes.js';
import { organizerEventRouter } from './modules/events/organizer-event.routes.js';
import { publicEventRouter } from './modules/events/public-event.routes.js';
import { ticketTypeRouter } from './modules/events/ticket-type.routes.js';
import { identityRouter } from './modules/identity/identity.routes.js';
import { orderRouter } from './modules/orders/order.routes.js';
import { orderPaymentRouter, paymentRouter } from './modules/payments/payment.routes.js';
import { checkInRouter } from './modules/tickets/check-in.routes.js';
import { statsRouter } from './modules/tickets/stats.routes.js';
import { ticketRouter } from './modules/tickets/ticket.routes.js';

// `configure` cho phép kiểm thử gắn thêm route giả vào /api.
export function createApp({ configure, logError } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(cookieParser());

  // Ảnh do người dùng tải lên. `nosniff` buộc trình duyệt tin Content-Type của máy chủ,
  // không tự đoán nội dung file thành HTML hay script.
  app.use(
    '/uploads',
    express.static(config.uploadDir, {
      index: false,
      dotfiles: 'deny',
      maxAge: '7d',
      setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
    }),
  );

  const api = express.Router();
  api.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  if (config.docsEnabled) mountApiDocs(api);
  api.use('/auth', identityRouter);
  api.use('/events', publicEventRouter);
  api.use('/organizer/events', organizerEventRouter);
  api.use('/organizer/events', checkInRouter);
  api.use('/organizer/events', statsRouter);
  api.use('/organizer/ticket-types', ticketTypeRouter);
  api.use('/admin/events', adminEventRouter);
  api.use('/orders', orderPaymentRouter);
  api.use('/orders', orderRouter);
  api.use('/payments', paymentRouter);
  api.use('/tickets', ticketRouter);
  configure?.(api);

  app.use('/api', api);
  app.use(notFound);
  app.use(createErrorHandler({ logError }));

  return app;
}

import cookieParser from 'cookie-parser';
import express from 'express';
import { createErrorHandler, notFound } from './middleware/error.js';
import { identityRouter } from './modules/identity/identity.routes.js';

// `configure` cho phép kiểm thử gắn thêm route giả vào /api.
export function createApp({ configure, logError } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(cookieParser());

  const api = express.Router();
  api.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  api.use('/auth', identityRouter);
  configure?.(api);

  app.use('/api', api);
  app.use(notFound);
  app.use(createErrorHandler({ logError }));

  return app;
}

import cookieParser from 'cookie-parser';
import express from 'express';
import { createErrorHandler, notFound } from './middleware/error.js';

// `configure` cho phép gắn thêm route vào /api; các module sẽ dùng nó,
// và kiểm thử dùng nó để dựng route giả.
export function createApp({ configure, logError } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(cookieParser());

  const api = express.Router();
  api.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });
  configure?.(api);

  app.use('/api', api);
  app.use(notFound);
  app.use(createErrorHandler({ logError }));

  return app;
}

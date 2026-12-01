import { createApp } from './app.js';
import { config } from './config.js';

const server = createApp().listen(config.port, () => {
  console.log(`API đang chạy ở cổng ${config.port}`);
});

// Docker gửi SIGTERM khi dừng container; đóng gọn để không cắt ngang yêu cầu.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}

import { createServer } from 'node:http';
import { createApp } from './app.js';
import { config } from './config.js';
import { startExpireOrdersJob } from './jobs/expire-orders.js';
import { attachRealtime, closeRealtime } from './modules/realtime/socket.js';

const server = createServer(createApp());
attachRealtime(server);
server.listen(config.port, () => {
  console.log(`API đang chạy ở cổng ${config.port}`);
});
const stopExpireOrdersJob = startExpireOrdersJob();

// Docker gửi SIGTERM khi dừng container; đóng gọn để không cắt ngang yêu cầu
// hay lượt quét đơn hết hạn đang chạy dở.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await stopExpireOrdersJob();
    await closeRealtime();
    process.exit(0);
  });
}

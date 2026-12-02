import { expireOverdueOrders } from '../modules/orders/order.service.js';

export const EXPIRE_INTERVAL_MS = 30_000;

// Tác vụ nền: cứ 30 giây quét một lần các đơn giữ chỗ quá hạn (mục 6.2 của spec).
// Trả về hàm dừng; hàm này chờ lượt quét đang chạy dở (nếu có) xong rồi mới kết thúc.
export function startExpireOrdersJob({ intervalMs = EXPIRE_INTERVAL_MS, logError = console.error } = {}) {
  let current = null;

  async function run() {
    try {
      await expireOverdueOrders(new Date(), { onError: logError });
    } catch (err) {
      // Ví dụ mất kết nối cơ sở dữ liệu: ghi lại rồi chờ lượt sau, không để tiến trình sập.
      logError(err);
    }
  }

  const timer = setInterval(() => {
    // Lượt trước chưa xong thì bỏ qua lượt này, không chạy chồng.
    if (current) return;
    current = run().finally(() => {
      current = null;
    });
  }, intervalMs);

  return async function stop() {
    clearInterval(timer);
    await current;
  };
}

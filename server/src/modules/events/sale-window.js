// Một hạng vé được bán trong khoảng nào và hiện đang ở tình trạng gì.
// Trang công khai dùng để hiển thị; module orders dùng để quyết định có cho đặt vé hay không,
// nên quy tắc chỉ được viết ở đây.

// opensAt = null nghĩa là bán ngay từ khi sự kiện được duyệt.
export function saleWindow(ticketType, event) {
  const closesAt = ticketType.saleEndAt ?? event.startAt;
  return {
    opensAt: ticketType.saleStartAt ?? null,
    // Không bao giờ bán sau khi sự kiện đã kết thúc, dù nhà tổ chức đặt đóng bán muộn hơn.
    closesAt: closesAt > event.endAt ? event.endAt : closesAt,
  };
}

// 'NOT_STARTED' | 'ON_SALE' | 'SOLD_OUT' | 'ENDED'
export function saleState(ticketType, event, now = new Date()) {
  const { opensAt, closesAt } = saleWindow(ticketType, event);
  if (now >= closesAt) return 'ENDED';
  if (opensAt && now < opensAt) return 'NOT_STARTED';
  return ticketType.available > 0 ? 'ON_SALE' : 'SOLD_OUT';
}

// Mọi thay đổi cột ticket_types.available đi qua file này (mục 10 của spec).
// Mỗi hàm là một câu lệnh nguyên tử: điều kiện nằm ngay trong WHERE, nên hai yêu cầu
// đồng thời không thể cùng đọc một giá trị cũ rồi ghi đè lên nhau.

// Số vé còn lại của một hạng vé vừa tạo: chưa bán vé nào.
export function initialAvailability(quantityTotal) {
  return quantityTotal;
}

// Giữ vé: trừ số vé còn lại nếu còn đủ. Trả false khi không đủ vé (hoặc hạng vé không thuộc
// sự kiện này). Đây là câu lệnh chống bán vượt ở mục 6.2 của spec: việc kiểm tra và việc trừ
// nằm trong cùng một UPDATE, nên PostgreSQL xếp hàng các yêu cầu tranh cùng một hạng vé.
export async function takeTickets(tx, { eventId, ticketTypeId, quantity }) {
  const updated = await tx.$executeRaw`
    UPDATE ticket_types
       SET available = available - ${quantity}
     WHERE id = ${ticketTypeId}
       AND event_id = ${eventId}
       AND available >= ${quantity}`;
  return updated === 1;
}

// Trả vé về kho. Chỉ được gọi sau khi đã chuyển đơn ra khỏi trạng thái PENDING
// trong cùng transaction (xem closePendingOrder), để không trả vé hai lần.
export async function returnTickets(tx, { ticketTypeId, quantity }) {
  await tx.$executeRaw`
    UPDATE ticket_types
       SET available = available + ${quantity}
     WHERE id = ${ticketTypeId}`;
}

// Đổi tổng số vé và dịch số vé còn lại đi đúng phần chênh, để số vé đã bán
// hoặc đang được giữ không thay đổi. Trả false nếu tổng mới nhỏ hơn số vé đã bán.
export async function resizeTicketType(tx, ticketTypeId, newQuantityTotal) {
  const updated = await tx.$executeRaw`
    UPDATE ticket_types
       SET available = available + (${newQuantityTotal} - quantity_total),
           quantity_total = ${newQuantityTotal},
           updated_at = now()
     WHERE id = ${ticketTypeId}
       AND available + (${newQuantityTotal} - quantity_total) >= 0`;
  return updated === 1;
}

// Đọc số vé còn lại ngay trong transaction đã sửa, để phát cho client sau khi commit.
export async function readAvailability(tx, ticketTypeIds) {
  const ids = [...new Set(ticketTypeIds)];
  if (ids.length === 0) return [];
  const rows = await tx.ticketType.findMany({
    where: { id: { in: ids } },
    select: { id: true, available: true },
    orderBy: { id: 'asc' },
  });
  return rows.map(({ id, available }) => ({ ticketTypeId: id, available }));
}

// Mọi thay đổi cột ticket_types.available đi qua file này (mục 10 của spec).
// Mỗi hàm là một câu lệnh nguyên tử: điều kiện nằm ngay trong WHERE, nên hai yêu cầu
// đồng thời không thể cùng đọc một giá trị cũ rồi ghi đè lên nhau.

// Số vé còn lại của một hạng vé vừa tạo: chưa bán vé nào.
export function initialAvailability(quantityTotal) {
  return quantityTotal;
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

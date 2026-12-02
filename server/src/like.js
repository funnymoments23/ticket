// Prisma đưa chuỗi tìm kiếm thẳng vào LIKE/ILIKE mà không xử lý ký tự đại diện,
// nên "%" sẽ khớp mọi thứ và "_" khớp một ký tự bất kỳ. Hàm này biến chúng thành chữ thường.
export function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

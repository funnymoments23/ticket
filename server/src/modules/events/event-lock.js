import { AppError } from '../../errors/app-error.js';

// Khoá dòng sự kiện đến hết transaction. Mọi thao tác đổi trạng thái sự kiện hoặc sửa
// hạng vé đều khoá dòng này trước, nên chúng lần lượt chờ nhau: trạng thái đọc được
// sau khi khoá sẽ không đổi giữa chừng.

function notFound() {
  return new AppError(404, 'NOT_FOUND', 'Không tìm thấy sự kiện.');
}

function toEvent(row) {
  return { id: row.id, status: row.status, startAt: row.start_at };
}

// Dành cho nhà tổ chức: sự kiện của người khác được coi như không tồn tại.
export async function lockOwnEvent(tx, organizerId, eventId) {
  const rows = await tx.$queryRaw`
    SELECT id, status, start_at FROM events
     WHERE id = ${eventId} AND organizer_id = ${organizerId}
       FOR UPDATE`;
  if (rows.length === 0) throw notFound();
  return toEvent(rows[0]);
}

// Dành cho admin: khoá bất kỳ sự kiện nào.
export async function lockEvent(tx, eventId) {
  const rows = await tx.$queryRaw`
    SELECT id, status, start_at FROM events
     WHERE id = ${eventId}
       FOR UPDATE`;
  if (rows.length === 0) throw notFound();
  return toEvent(rows[0]);
}

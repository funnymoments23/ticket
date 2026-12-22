import { Server } from 'socket.io';

// Một tiến trình chỉ gắn một máy chủ Socket.IO. Các bài kiểm thử gọi REST không gắn
// Socket.IO thì emitAvailability không làm gì.
let realtimeServer = null;

function eventRoom(eventId) {
  return `event:${eventId}`;
}

// Chấp nhận id sự kiện dạng số hoặc chuỗi số dương; mọi giá trị khác đều bị bỏ qua.
function parseEventId(value) {
  const id = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function reply(callback, payload) {
  if (typeof callback === 'function') callback(payload);
}

export function attachRealtime(httpServer) {
  const io = new Server(httpServer, { serveClient: false });

  io.on('connection', (socket) => {
    socket.on('join:event', (eventId, callback) => {
      const id = parseEventId(eventId);
      if (!id) {
        reply(callback, { ok: false, code: 'INVALID_EVENT' });
        return;
      }
      socket.join(eventRoom(id));
      reply(callback, { ok: true });
    });

    socket.on('leave:event', (eventId, callback) => {
      const id = parseEventId(eventId);
      if (!id) {
        reply(callback, { ok: false, code: 'INVALID_EVENT' });
        return;
      }
      socket.leave(eventRoom(id));
      reply(callback, { ok: true });
    });
  });

  realtimeServer = io;
  return io;
}

export function closeRealtime(io = realtimeServer) {
  if (!io) return Promise.resolve();
  if (realtimeServer === io) realtimeServer = null;
  return new Promise((resolve) => io.close(() => resolve()));
}

// Chỉ gọi sau khi transaction đổi available đã commit, để không phát số liệu của thay đổi bị huỷ.
export function emitAvailability(eventId, updates) {
  if (!realtimeServer) return;
  const room = realtimeServer.to(eventRoom(eventId));
  for (const { ticketTypeId, available } of updates) {
    room.emit('availability', { ticketTypeId, available });
  }
}

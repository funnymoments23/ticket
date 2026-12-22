import { io } from 'socket.io-client'

// Mở một kết nối Socket.IO tới chính máy chủ đang phục vụ trang (cùng origin) và vào
// phòng của sự kiện. Mỗi lần kết nối hoặc kết nối lại, gọi `onConnected` để trang tải lại
// số vé qua REST trước, rồi mới vào phòng và nhận sự kiện `availability`.
export function subscribeAvailability(eventId, { onConnected, onAvailability } = {}) {
  const socket = io({ autoConnect: false })
  let active = true

  async function joinRoom() {
    try {
      await socket.timeout(5000).emitWithAck('join:event', String(eventId))
    } catch {
      // Chưa vào được phòng thì để lần kết nối sau thử lại; trang vẫn dùng số liệu REST.
    }
  }

  socket.on('connect', async () => {
    try {
      await onConnected?.()
    } catch {
      // Lỗi tải REST do React Query phía trang xử lý; vẫn vào phòng để nhận cập nhật tiếp theo.
    }
    if (active && socket.connected) await joinRoom()
  })

  socket.on('availability', (update) => {
    if (active) onAvailability?.(update)
  })

  socket.connect()

  return () => {
    active = false
    socket.removeAllListeners()
    socket.disconnect()
  }
}

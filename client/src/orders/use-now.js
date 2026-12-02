import { useEffect, useState } from 'react'

// Thời điểm hiện tại (mili giây), tự cập nhật mỗi giây khi `ticking` là true.
// Dùng cho đồng hồ đếm ngược; tắt đi khi không còn gì để đếm để trang không dựng lại vô ích.
export function useNow(ticking) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!ticking) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [ticking])

  return now
}

import dayjs from 'dayjs'

export const DATE_TIME_FORMAT = 'DD/MM/YYYY HH:mm'

export function formatDateTime(value) {
  return dayjs(value).format(DATE_TIME_FORMAT)
}

// "24/12/2026 19:00 – 22:00" nếu cùng ngày, ngược lại ghi đủ cả hai đầu.
export function formatDateTimeRange(start, end) {
  const from = dayjs(start)
  const to = dayjs(end)
  const endText = from.isSame(to, 'day') ? to.format('HH:mm') : to.format(DATE_TIME_FORMAT)
  return `${from.format(DATE_TIME_FORMAT)} – ${endText}`
}

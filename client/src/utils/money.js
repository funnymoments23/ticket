// Tiền trong hệ thống là số nguyên VND.

export function groupThousands(value) {
  if (value === undefined || value === null || value === '') return ''
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export function parseDigits(text) {
  return String(text ?? '').replace(/\D/g, '')
}

export function formatVnd(amount) {
  return `${groupThousands(amount)} ₫`
}

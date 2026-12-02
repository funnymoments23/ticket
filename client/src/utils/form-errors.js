// Gắn lỗi máy chủ trả về (details: [{ field, message }]) vào đúng ô nhập của form Ant Design.
// Trả true nếu đã gắn được ít nhất một lỗi, để nơi gọi biết có cần hiện thông báo chung không.
export function applyServerErrors(form, error) {
  const knownFields = new Set(Object.keys(form.getFieldsValue(true)))
  const byField = new Map()

  for (const { field, message } of error?.details ?? []) {
    if (!knownFields.has(field)) continue
    byField.set(field, [...(byField.get(field) ?? []), message])
  }

  if (byField.size === 0) return false
  form.setFields([...byField].map(([name, errors]) => ({ name, errors })))
  return true
}

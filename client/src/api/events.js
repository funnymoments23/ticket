import { api } from './client.js'

export const eventKeys = {
  list: (filters) => ['events', 'list', filters],
  detail: (id) => ['events', 'detail', String(id)],
}

// filters: { q, from, to, page }; from và to là chuỗi ISO. Trường trống được bỏ qua.
export function listEvents(filters, { signal } = {}) {
  const query = new URLSearchParams()
  for (const [name, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') query.set(name, value)
  }
  const suffix = query.size > 0 ? `?${query}` : ''
  return api(`/events${suffix}`, { signal })
}

export async function getEvent(id, { signal } = {}) {
  const { event } = await api(`/events/${id}`, { signal })
  return event
}

import { api } from './client.js'

export const adminEventKeys = {
  all: ['admin', 'events'],
  list: (status) => ['admin', 'events', status],
}

export async function listReviewEvents(status) {
  const { events } = await api(`/admin/events?status=${encodeURIComponent(status)}`)
  return events
}

export async function approveEvent(id) {
  const { event } = await api(`/admin/events/${id}/approve`, { method: 'POST' })
  return event
}

export async function rejectEvent(id, reason) {
  const { event } = await api(`/admin/events/${id}/reject`, { method: 'POST', body: { reason } })
  return event
}

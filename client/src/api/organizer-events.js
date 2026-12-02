import { api } from './client.js'

export const organizerEventKeys = {
  all: ['organizer', 'events'],
  detail: (id) => ['organizer', 'events', String(id)],
}

export async function listOrganizerEvents() {
  const { events } = await api('/organizer/events')
  return events
}

export async function getOrganizerEvent(id) {
  const { event } = await api(`/organizer/events/${id}`)
  return event
}

export async function createOrganizerEvent(input) {
  const { event } = await api('/organizer/events', { method: 'POST', body: input })
  return event
}

export async function updateOrganizerEvent(id, changes) {
  const { event } = await api(`/organizer/events/${id}`, { method: 'PATCH', body: changes })
  return event
}

export async function uploadEventBanner(id, file) {
  const form = new FormData()
  form.append('banner', file)
  const { event } = await api(`/organizer/events/${id}/banner`, { method: 'POST', body: form })
  return event
}

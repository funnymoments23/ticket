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

export async function submitOrganizerEvent(id) {
  const { event } = await api(`/organizer/events/${id}/submit`, { method: 'POST' })
  return event
}

export async function checkInTicket(eventId, code) {
  const { ticket } = await api(`/organizer/events/${eventId}/check-in`, { method: 'POST', body: { code } })
  return ticket
}

export async function uploadEventBanner(id, file) {
  const form = new FormData()
  form.append('banner', file)
  const { event } = await api(`/organizer/events/${id}/banner`, { method: 'POST', body: form })
  return event
}

export async function createTicketType(eventId, input) {
  const { ticketType } = await api(`/organizer/events/${eventId}/ticket-types`, { method: 'POST', body: input })
  return ticketType
}

export async function updateTicketType(id, changes) {
  const { ticketType } = await api(`/organizer/ticket-types/${id}`, { method: 'PATCH', body: changes })
  return ticketType
}

export function deleteTicketType(id) {
  return api(`/organizer/ticket-types/${id}`, { method: 'DELETE' })
}

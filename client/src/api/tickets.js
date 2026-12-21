import { api } from './client.js'

export const ticketKeys = {
  all: ['tickets'],
  list: ['tickets', 'list'],
}

export async function listTickets({ signal } = {}) {
  const { tickets } = await api('/tickets', { signal })
  return tickets
}

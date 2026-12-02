import { api } from './client.js'

export const orderKeys = {
  all: ['orders'],
  list: ['orders', 'list'],
  detail: (id) => ['orders', 'detail', String(id)],
}

// items: [{ ticketTypeId, quantity }]
export async function createOrder({ eventId, items }) {
  const { order } = await api('/orders', { method: 'POST', body: { eventId, items } })
  return order
}

export async function listOrders({ signal } = {}) {
  const { orders } = await api('/orders', { signal })
  return orders
}

export async function getOrder(id, { signal } = {}) {
  const { order } = await api(`/orders/${id}`, { signal })
  return order
}

export async function cancelOrder(id) {
  const { order } = await api(`/orders/${id}/cancel`, { method: 'POST' })
  return order
}

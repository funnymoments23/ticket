import { positiveIntParam } from '../../params.js';
import * as statsService from './stats.service.js';

function eventId(req) {
  return positiveIntParam(req.params.id, 'sự kiện');
}

export async function getStats(req, res) {
  res.json({ stats: await statsService.getEventStats(req.user.id, eventId(req)) });
}

export async function listOrders(req, res) {
  res.json({ orders: await statsService.listEventOrders(req.user.id, eventId(req)) });
}

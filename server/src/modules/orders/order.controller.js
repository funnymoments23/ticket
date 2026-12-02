import { positiveIntParam } from '../../params.js';
import { parseInput } from '../../validation.js';
import { createOrderSchema } from './order.schemas.js';
import * as orderService from './order.service.js';

export async function create(req, res) {
  const input = parseInput(createOrderSchema, req.body);
  res.status(201).json({ order: await orderService.createHold({ userId: req.user.id, ...input }) });
}

export async function list(req, res) {
  res.json({ orders: await orderService.listOrders(req.user.id) });
}

export async function get(req, res) {
  const orderId = positiveIntParam(req.params.id, 'đơn hàng');
  res.json({ order: await orderService.getOrder(req.user.id, orderId) });
}

export async function cancel(req, res) {
  const orderId = positiveIntParam(req.params.id, 'đơn hàng');
  res.json({ order: await orderService.cancelOrder(req.user.id, orderId) });
}

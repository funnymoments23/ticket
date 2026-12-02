import { parseInput } from '../../validation.js';
import { positiveIntParam } from '../../params.js';
import { createTicketTypeSchema, updateTicketTypeSchema } from './ticket-type.schemas.js';
import * as ticketTypeService from './ticket-type.service.js';

export async function create(req, res) {
  const eventId = positiveIntParam(req.params.id, 'sự kiện');
  const input = parseInput(createTicketTypeSchema, req.body);
  res.status(201).json({ ticketType: await ticketTypeService.addTicketType(req.user.id, eventId, input) });
}

export async function update(req, res) {
  const ticketTypeId = positiveIntParam(req.params.id, 'hạng vé');
  const input = parseInput(updateTicketTypeSchema, req.body);
  res.json({ ticketType: await ticketTypeService.updateTicketType(req.user.id, ticketTypeId, input) });
}

export async function remove(req, res) {
  const ticketTypeId = positiveIntParam(req.params.id, 'hạng vé');
  await ticketTypeService.deleteTicketType(req.user.id, ticketTypeId);
  res.status(204).end();
}

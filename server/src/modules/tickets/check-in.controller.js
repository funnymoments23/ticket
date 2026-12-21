import { positiveIntParam } from '../../params.js';
import { parseInput } from '../../validation.js';
import { checkInSchema } from './check-in.schemas.js';
import * as checkInService from './check-in.service.js';

export async function checkIn(req, res) {
  const eventId = positiveIntParam(req.params.id, 'sự kiện');
  const { code } = parseInput(checkInSchema, req.body);
  const ticket = await checkInService.checkIn(req.user.id, eventId, code);
  res.json({ ticket });
}

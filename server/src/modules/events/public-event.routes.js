import { Router } from 'express';
import { positiveIntParam } from '../../params.js';
import { parseInput } from '../../validation.js';
import { listEventsSchema } from './public-event.schemas.js';
import * as publicEventService from './public-event.service.js';

// Trang công khai: không cần đăng nhập, chỉ thấy sự kiện đã duyệt.
export const publicEventRouter = Router();

publicEventRouter.get('/', async (req, res) => {
  res.json(await publicEventService.listPublicEvents(parseInput(listEventsSchema, req.query)));
});

publicEventRouter.get('/:id', async (req, res) => {
  const eventId = positiveIntParam(req.params.id, 'sự kiện');
  res.json({ event: await publicEventService.getPublicEvent(eventId) });
});

import { AppError } from '../../errors/app-error.js';
import { parseInput } from '../../validation.js';
import { receiveBanner } from './banner.js';
import { createEventSchema, updateEventSchema } from './event.schemas.js';
import * as eventService from './event.service.js';

// Mã sự kiện trên đường dẫn phải là số nguyên dương; sai dạng thì coi như không tồn tại.
function eventId(req) {
  if (!/^[1-9]\d{0,9}$/.test(req.params.id)) {
    throw new AppError(404, 'NOT_FOUND', 'Không tìm thấy sự kiện.');
  }
  return Number(req.params.id);
}

export async function list(req, res) {
  res.json({ events: await eventService.listOwnEvents(req.user.id) });
}

export async function create(req, res) {
  const event = await eventService.createEvent(req.user.id, parseInput(createEventSchema, req.body));
  res.status(201).json({ event });
}

export async function get(req, res) {
  res.json({ event: await eventService.getOwnEvent(req.user.id, eventId(req)) });
}

export async function update(req, res) {
  const changes = parseInput(updateEventSchema, req.body);
  res.json({ event: await eventService.updateOwnEvent(req.user.id, eventId(req), changes) });
}

export async function uploadBanner(req, res) {
  const id = eventId(req);
  await eventService.assertBannerEditable(req.user.id, id);
  const buffer = await receiveBanner(req, res);
  res.json({ event: await eventService.replaceBanner(req.user.id, id, buffer) });
}

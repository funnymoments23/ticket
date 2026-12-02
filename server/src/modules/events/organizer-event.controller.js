import { positiveIntParam } from '../../params.js';
import { parseInput } from '../../validation.js';
import { receiveBanner } from './banner.js';
import { createEventSchema, updateEventSchema } from './event.schemas.js';
import * as eventService from './event.service.js';
import * as reviewService from './review.service.js';

function eventId(req) {
  return positiveIntParam(req.params.id, 'sự kiện');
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

export async function submit(req, res) {
  res.json({ event: await reviewService.submitOwnEvent(req.user.id, eventId(req)) });
}

export async function uploadBanner(req, res) {
  const id = eventId(req);
  await eventService.assertBannerEditable(req.user.id, id);
  const buffer = await receiveBanner(req, res);
  res.json({ event: await eventService.replaceBanner(req.user.id, id, buffer) });
}

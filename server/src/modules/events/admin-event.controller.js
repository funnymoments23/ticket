import { positiveIntParam } from '../../params.js';
import { parseInput } from '../../validation.js';
import { rejectSchema, reviewListSchema } from './review.schemas.js';
import * as reviewService from './review.service.js';

function eventId(req) {
  return positiveIntParam(req.params.id, 'sự kiện');
}

export async function list(req, res) {
  const { status } = parseInput(reviewListSchema, req.query);
  res.json({ events: await reviewService.listForReview(status) });
}

export async function approve(req, res) {
  res.json({ event: await reviewService.approveEvent(req.user.id, eventId(req)) });
}

export async function reject(req, res) {
  const id = eventId(req);
  const { reason } = parseInput(rejectSchema, req.body);
  res.json({ event: await reviewService.rejectEvent(req.user.id, id, reason) });
}

import { parseInput } from '../../validation.js';
import { loginSchema, registerSchema } from './identity.schemas.js';
import * as identityService from './identity.service.js';
import { clearTokenCookie, setTokenCookie } from './token.js';

export async function register(req, res) {
  const user = await identityService.register(parseInput(registerSchema, req.body));
  setTokenCookie(res, user);
  res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await identityService.login(parseInput(loginSchema, req.body));
  setTokenCookie(res, user);
  res.json({ user });
}

export function logout(req, res) {
  clearTokenCookie(res);
  res.status(204).end();
}

export async function me(req, res) {
  res.json({ user: await identityService.getCurrentUser(req.user.id) });
}

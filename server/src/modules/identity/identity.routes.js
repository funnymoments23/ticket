import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import * as controller from './identity.controller.js';

export const identityRouter = Router();

identityRouter.post('/register', controller.register);
identityRouter.post('/login', controller.login);
// Không yêu cầu đăng nhập: đăng xuất khi phiên đã hết hạn vẫn phải thành công.
identityRouter.post('/logout', controller.logout);
identityRouter.get('/me', requireAuth, controller.me);

import request from 'supertest';
import { expect } from 'vitest';

export const accounts = {
  buyer: { email: 'mua@example.com', password: 'mat-khau-123', fullName: 'Người Mua', role: 'BUYER' },
  organizer: {
    email: 'btc@example.com',
    password: 'mat-khau-123',
    fullName: 'Ban Tổ Chức',
    role: 'ORGANIZER',
    organizationName: 'Công ty Sự Kiện',
  },
  otherOrganizer: {
    email: 'btc-khac@example.com',
    password: 'mat-khau-123',
    fullName: 'Ban Tổ Chức Khác',
    role: 'ORGANIZER',
    organizationName: 'Công ty Khác',
  },
};

// Đăng ký một tài khoản và trả về agent giữ cookie phiên của tài khoản đó.
export async function registerAgent(app, account) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send(account);
  expect(res.status).toBe(201);
  agent.user = res.body.user;
  return agent;
}

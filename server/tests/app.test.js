import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { AppError } from '../src/errors/app-error.js';

describe('GET /api/health', () => {
  it('trả 200 và trạng thái ok', async () => {
    const res = await request(createApp()).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('xử lý lỗi', () => {
  it('route không tồn tại trả 404 theo định dạng lỗi chung', async () => {
    const res = await request(createApp()).get('/api/khong-co');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'NOT_FOUND', message: expect.any(String) },
    });
  });

  it('AppError được đổi thành đúng mã trạng thái và mã lỗi', async () => {
    const app = createApp({
      configure(router) {
        router.get('/het-ve', () => {
          throw new AppError(409, 'SOLD_OUT', 'Hạng vé này không còn đủ số lượng.');
        });
      },
    });

    const res = await request(app).get('/api/het-ve');

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: { code: 'SOLD_OUT', message: 'Hạng vé này không còn đủ số lượng.' },
    });
  });

  it('lỗi không lường trước trả 500 và không lộ chi tiết', async () => {
    const logError = vi.fn();
    const app = createApp({
      logError,
      configure(router) {
        router.get('/no', async () => {
          throw new Error('mật khẩu cơ sở dữ liệu là 123');
        });
      },
    });

    const res = await request(app).get('/api/no');

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('123');
    expect(logError).toHaveBeenCalledOnce();
  });

  it('JSON sai cú pháp trả 422', async () => {
    const res = await request(createApp())
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{sai');

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

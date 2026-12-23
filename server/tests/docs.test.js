import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { loadOpenApiSpec } from '../src/docs.js';

const EXPECTED_APIS = [
  'GET /health',
  'POST /auth/register',
  'POST /auth/login',
  'POST /auth/logout',
  'GET /auth/me',
  'GET /events',
  'GET /events/{id}',
  'GET /organizer/events',
  'POST /organizer/events',
  'GET /organizer/events/{id}',
  'PATCH /organizer/events/{id}',
  'POST /organizer/events/{id}/banner',
  'POST /organizer/events/{id}/submit',
  'POST /organizer/events/{id}/ticket-types',
  'PATCH /organizer/ticket-types/{id}',
  'DELETE /organizer/ticket-types/{id}',
  'GET /admin/events',
  'POST /admin/events/{id}/approve',
  'POST /admin/events/{id}/reject',
  'POST /orders',
  'GET /orders',
  'GET /orders/{id}',
  'POST /orders/{id}/cancel',
  'POST /orders/{id}/pay',
  'GET /payments/vnpay/ipn',
  'GET /payments/vnpay/return',
  'GET /tickets',
  'POST /organizer/events/{id}/check-in',
  'GET /organizer/events/{id}/stats',
  'GET /organizer/events/{id}/orders',
];
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'];

function collectRefs(node, refs = []) {
  if (Array.isArray(node)) {
    for (const item of node) collectRefs(item, refs);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') refs.push(value);
      else collectRefs(value, refs);
    }
  }
  return refs;
}

function resolveRef(spec, ref) {
  return ref
    .replace(/^#\//, '')
    .split('/')
    .reduce((node, key) => node?.[key], spec);
}

describe('tài liệu API OpenAPI', () => {
  it('phục vụ Swagger UI tại /api/docs/', async () => {
    const app = createApp();
    const res = await request(app).get('/api/docs/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('swagger-ui');
    expect(res.text).toContain('API đặt vé sự kiện');

    const css = await request(app).get('/api/docs/swagger-ui.css');
    expect(css.status).toBe(200);
    expect(css.headers['content-type']).toContain('text/css');

    for (const asset of ['swagger-ui-bundle.js', 'swagger-ui-init.js']) {
      const file = await request(app).get(`/api/docs/${asset}`);
      expect(file.status, asset).toBe(200);
    }
  });

  it('tệp đặc tả có đủ 30 API và mọi $ref đều tồn tại', async () => {
    const res = await request(createApp()).get('/api/docs/openapi.yaml');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('yaml');

    const spec = loadOpenApiSpec();
    expect(spec.openapi).toMatch(/^3\./);

    const operations = [];
    for (const [path, item] of Object.entries(spec.paths)) {
      for (const method of HTTP_METHODS) {
        if (item[method]) operations.push(`${method.toUpperCase()} ${path}`);
      }
    }
    expect(operations.sort()).toEqual([...EXPECTED_APIS].sort());

    const refs = collectRefs(spec);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(resolveRef(spec, ref), ref).toBeDefined();
    }

    const codes = operations
      .map((line) => {
        const [method, path] = line.split(' ');
        return spec.paths[path][method.toLowerCase()]['x-api-code'];
      })
      .sort();
    expect(codes).toEqual(Array.from({ length: 30 }, (_, i) => `API-${String(i + 1).padStart(2, '0')}`).sort());
  });

  it('tắt /api/docs khi NODE_ENV=production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    try {
      const { createApp: createProductionApp } = await import('../src/app.js');
      const res = await request(createProductionApp()).get('/api/docs/');

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('bật lại /api/docs khi DOCS_ENABLED=true kể cả trong production', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DOCS_ENABLED', 'true');
    try {
      const { createApp: createProductionApp } = await import('../src/app.js');
      const res = await request(createProductionApp()).get('/api/docs/');

      expect(res.status).toBe(200);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

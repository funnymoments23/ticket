import os from 'node:os';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { toTestDatabaseUrl } from './tests/helpers/test-db-url.js';

try {
  process.loadEnvFile();
} catch {}

const databaseUrl = process.env.DATABASE_URL ?? 'postgresql://ticket:ticket@localhost:5432/ticket';
process.env.DATABASE_URL = toTestDatabaseUrl(databaseUrl);

export default defineConfig({
  test: {
    globalSetup: './tests/helpers/global-setup.js',
    env: {
      DATABASE_URL: process.env.DATABASE_URL,
      // Ảnh tải lên trong lúc kiểm thử nằm ở thư mục tạm, không lẫn vào ảnh thật.
      UPLOAD_DIR: path.join(os.tmpdir(), 'ticket-test-uploads'),
      // Khoá giả để kiểm thử ký và kiểm tra chữ ký VNPay, không phải khoá sandbox thật.
      VNP_HASH_SECRET: 'khoa-bi-mat-chi-de-kiem-thu',
      VNP_TMN_CODE: 'TESTCODE',
    },
    // Các file kiểm thử dùng chung một cơ sở dữ liệu nên chạy lần lượt.
    fileParallelism: false,
  },
});

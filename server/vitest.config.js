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
    env: { DATABASE_URL: process.env.DATABASE_URL },
    // Các file kiểm thử dùng chung một cơ sở dữ liệu nên chạy lần lượt.
    fileParallelism: false,
  },
});

import { execSync } from 'node:child_process';
import pg from 'pg';

// Chạy một lần trước toàn bộ kiểm thử: tạo cơ sở dữ liệu kiểm thử nếu chưa có
// rồi áp dụng mọi migration lên nó.
export default async function setup() {
  const testUrl = new URL(process.env.DATABASE_URL);
  const testDbName = testUrl.pathname.slice(1);

  const adminUrl = new URL(testUrl);
  adminUrl.pathname = '/postgres';
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  try {
    await client.connect();
  } catch (cause) {
    throw new Error(
      'Không kết nối được PostgreSQL. Hãy chạy `docker compose up -d db` ở thư mục gốc trước khi chạy kiểm thử.',
      { cause },
    );
  }
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [testDbName]);
    if (rowCount === 0) {
      await client.query(`CREATE DATABASE "${testDbName}"`);
    }
  } finally {
    await client.end();
  }

  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: testUrl.toString() },
    stdio: 'pipe',
  });
}

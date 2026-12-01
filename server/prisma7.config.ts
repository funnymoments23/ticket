import { defineConfig } from "prisma/config";

// Prisma không tự đọc .env; nạp bằng API có sẵn của Node, bỏ qua nếu không có file (ví dụ trong Docker).
try {
  process.loadEnvFile();
} catch {}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});

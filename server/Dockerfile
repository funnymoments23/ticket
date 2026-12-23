FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production

# Schema phải có trước `npm ci` vì bước postinstall sinh Prisma Client từ nó.
COPY package.json package-lock.json prisma7.config.ts ./
COPY prisma ./prisma
RUN npm ci --omit=dev

COPY src ./src
# Đặc tả OpenAPI để có thể bật /api/docs bằng DOCS_ENABLED=true khi cần.
COPY docs ./docs
# Thư mục ảnh tải lên phải thuộc về người dùng node thì server mới ghi được.
RUN mkdir -p uploads && chown node:node uploads
USER node
EXPOSE 3000

# Áp dụng migration, tạo admin nếu chưa có (seed chạy lại nhiều lần không sao) rồi khởi động API.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run seed && node src/server.js"]

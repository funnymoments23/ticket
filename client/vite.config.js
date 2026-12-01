import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Khi chạy dev, chuyển /api sang server Express để dùng chung một origin (cookie hoạt động).
    proxy: {
      '/api': process.env.API_URL ?? 'http://localhost:3000',
    },
  },
})

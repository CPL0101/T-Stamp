import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Khi chạy dev, các lời gọi /api được chuyển tới backend ở cổng 4000
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: { '/api': process.env.API_URL || 'http://localhost:4000' },
  },
});

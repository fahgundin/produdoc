import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** Só `vite dev`, só em localhost: este painel não tem build de produção de propósito. */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    host: '127.0.0.1',
    proxy: {
      '/api': { target: 'http://127.0.0.1:3333', rewrite: (p) => p.replace(/^\/api/, '') },
    },
  },
});

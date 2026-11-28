import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

/** Só `vite dev`, só em localhost: este painel não tem build de produção de propósito. */
export default defineConfig(({ mode }) => {
  // O .env da raiz não vira `process.env` sozinho: lê aqui para repassar o DEBUG_TOKEN e a PORTA.
  const env = loadEnv(mode, '../..', '');
  return {
    plugins: [react()],
    server: {
      port: 5174,
      host: '127.0.0.1',
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${env.PORTA ?? 3333}`,
          // O `Host` chega à API como o dela (127.0.0.1:<porta>), o que a checagem anti DNS rebinding exige.
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/api/, ''),
          // Com DEBUG_TOKEN, o proxy injeta o cabeçalho: o token não chega ao navegador.
          ...(env.DEBUG_TOKEN ? { headers: { 'x-debug-token': env.DEBUG_TOKEN } } : {}),
        },
      },
    },
  };
});

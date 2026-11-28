import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'apps/*/src/**/*.test.{ts,tsx}',
      'apps/*/test/**/*.test.ts',
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**', 'apps/*/src/**'],
      exclude: [
        '**/*.sql',
        '**/*.test.*',
        '**/index.ts',
        'apps/api/src/servidor.ts',
        'apps/api/src/embargos-atualizar.ts',
        'apps/painel/src/main.tsx',
        'packages/contratos/scripts/**',
      ],
      // O núcleo (domínio + aplicação) tem barra mais alta: é onde mora a regra de negócio.
      thresholds: {
        'packages/dominio/src/**': { lines: 95, branches: 90, functions: 95, statements: 95 },
        'packages/aplicacao/src/**': { lines: 90, branches: 85, functions: 90, statements: 90 },
        lines: 80,
      },
    },
  },
});

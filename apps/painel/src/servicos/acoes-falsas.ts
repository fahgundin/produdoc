import { vi } from 'vitest';
import type { ClienteApiAcoes } from './cliente-api';

export const acoesFalsas = (): ClienteApiAcoes => ({
  criar: vi.fn(),
  alterar: vi.fn(),
  mudarEstado: vi.fn(),
});

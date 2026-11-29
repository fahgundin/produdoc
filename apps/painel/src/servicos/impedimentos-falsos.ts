import { vi } from 'vitest';
import type { ClienteApiImpedimentos } from './cliente-api';

export const impedimentosFalsos = (): ClienteApiImpedimentos => ({
  registrar: vi.fn(),
  alterar: vi.fn(),
  mudarEstado: vi.fn(),
});

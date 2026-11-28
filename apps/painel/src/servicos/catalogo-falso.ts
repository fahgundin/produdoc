import { vi } from 'vitest';
import type { ClienteApiCatalogo } from './cliente-api';

export const catalogoFalso = (): ClienteApiCatalogo => ({
  listarRequisitos: vi.fn().mockResolvedValue([]),
  salvarRequisito: vi.fn(),
  situacaoDoRequisito: vi.fn(),
  listarModelos: vi.fn().mockResolvedValue([]),
  salvarModelo: vi.fn(),
  preverAplicabilidade: vi.fn(),
  montar: vi.fn(),
  acrescentar: vi.fn(),
  dispensar: vi.fn(),
});

import { vi } from 'vitest';
import { acoesFalsas } from './acoes-falsas';
import { impedimentosFalsos } from './impedimentos-falsos';
import { catalogoFalso } from './catalogo-falso';
import type { ClienteApi } from './cliente-api';

/** `ClienteApi` falso para testes de componente: cada teste sobrescreve só o que usa. */
export const clienteFalso = (): ClienteApi => ({
  catalogo: catalogoFalso(),
  acoes: acoesFalsas(),
  impedimentos: impedimentosFalsos(),
  entrar: vi.fn(),
  usuarioAtual: vi.fn().mockResolvedValue(null),
  sair: vi.fn(),
  listarFichas: vi.fn().mockResolvedValue([]),
  buscarFicha: vi.fn().mockResolvedValue({
    id: 'l1',
    nomeResponsavel: 'Ana Teste',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    progresso: 0,
    proximoPasso: null,
    etapa: 'novo-lead',
    aguardandoResposta: false,
    instituicaoId: null,
    intermediarioId: null,
    atualizadaEm: '2026-11-28T12:00:00.000Z',
    telefone: '5565999990001',
    cpfMascarado: null,
    checklist: { modeloId: null, itens: [], historico: [] },
    dadosCadastrais: {},
    eventos: [],
    criadaEm: '2026-11-28T12:00:00.000Z',
  }),
  criarFicha: vi.fn(),
  enviarBoasVindas: vi.fn(),
  atualizarDocumento: vi.fn(),
  registrarDado: vi.fn(),
  confirmarDado: vi.fn(),
  marcarParaPerguntar: vi.fn(),
  ouvirAudio: vi.fn(),
  exportarFicha: vi.fn(),
  responderAoAgricultor: vi.fn(),
  devolverAoBot: vi.fn(),
  listarLeads: vi.fn().mockResolvedValue({ diasParaAlerta: 3, itens: [] }),
  assumirLead: vi.fn(),
  descartarLead: vi.fn(),
  atribuirLead: vi.fn(),
  listarColegas: vi.fn().mockResolvedValue([]),
});

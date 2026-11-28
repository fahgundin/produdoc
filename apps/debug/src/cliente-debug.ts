import {
  ConversaSchema,
  EstadoDoDebugSchema,
  ExecucaoSchema,
  FamiliaDoDebugSchema,
  ResultadoDoDebugSchema,
  type CenarioDto,
  type ConversaDto,
  type EstadoDoDebugDto,
  type ExecucaoDto,
  type FamiliaDoDebugDto,
  type MensagemSimuladaEntradaDto,
  type ResultadoDoDebugDto,
  type SimulacoesDto,
} from '@produdoc/contratos';
import { z } from 'zod';

/** Cliente das rotas /debug. Toda resposta é validada pelo contrato. */
export interface ClienteDebug {
  estado(): Promise<EstadoDoDebugDto>;
  verificarAdaptadores(): Promise<EstadoDoDebugDto>;
  simular(s: Partial<SimulacoesDto>): Promise<EstadoDoDebugDto>;
  familias(): Promise<FamiliaDoDebugDto[]>;
  enviar(m: MensagemSimuladaEntradaDto): Promise<ResultadoDoDebugDto>;
  conversa(telefone: string): Promise<ConversaDto>;
  execucoes(): Promise<ExecucaoDto[]>;
  cenario(c: CenarioDto): Promise<ResultadoDoDebugDto>;
}

export function criarClienteDebug(
  base = '/api',
  buscar: typeof fetch = (...a) => fetch(...a),
): ClienteDebug {
  const pedir = async <T extends z.ZodType>(schema: T, caminho: string, init?: RequestInit) => {
    const r = await buscar(`${base}${caminho}`, {
      ...init,
      // `x-produdoc-debug` autoriza as mudanças de estado: a API recusa POST/PUT sem ele (proteção contra CSRF).
      headers: { 'content-type': 'application/json', 'x-produdoc-debug': '1' },
    });
    if (r.status === 404)
      throw new Error('Debug desligado na API: suba com DEBUG_PAINEL=sim (ver docs/debug.md)');
    const corpo: unknown = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((corpo as { mensagem?: string }).mensagem ?? `Erro ${r.status}`);
    return schema.parse(corpo);
  };
  const lista = <T extends z.ZodType>(s: T) => z.object({ itens: z.array(s) });
  return {
    estado: () => pedir(EstadoDoDebugSchema, '/debug/estado'),
    verificarAdaptadores: () =>
      pedir(EstadoDoDebugSchema, '/debug/adaptadores/verificacao', { method: 'POST' }),
    simular: (s) =>
      pedir(EstadoDoDebugSchema, '/debug/simulacoes', { method: 'PUT', body: JSON.stringify(s) }),
    familias: async () => (await pedir(lista(FamiliaDoDebugSchema), '/debug/familias')).itens,
    enviar: (m) =>
      pedir(ResultadoDoDebugSchema, '/debug/mensagens', {
        method: 'POST',
        body: JSON.stringify(m),
      }),
    conversa: (t) => pedir(ConversaSchema, `/debug/conversas/${encodeURIComponent(t)}`),
    execucoes: async () => (await pedir(lista(ExecucaoSchema), '/debug/execucoes')).itens,
    cenario: (c) => pedir(ResultadoDoDebugSchema, `/debug/cenarios/${c}`, { method: 'POST' }),
  };
}

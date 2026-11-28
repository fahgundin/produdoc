import { semDadosDeConexao } from '../privacidade';

/**
 * Diagnóstico dos adaptadores ligados na raiz de composição.
 * `real` / `simulado` / `nao-configurado` dizem O QUE está ligado; só `verificar()` diz se FUNCIONA.
 */
export type EstadoDoAdaptador = 'real' | 'simulado' | 'nao-configurado' | 'erro';

export interface Verificacao {
  em: Date;
  ok: boolean;
  detalhe: string;
}

export interface AdaptadorDiagnosticavel {
  porta: string;
  adaptador: string;
  tipo: Exclude<EstadoDoAdaptador, 'erro'>;
  observacao?: string;
  verificar?: () => Promise<string>;
}

export class Diagnostico {
  private readonly ultimas = new Map<string, Verificacao>();

  constructor(
    private readonly adaptadores: AdaptadorDiagnosticavel[],
    private readonly agora: () => Date,
  ) {}

  estado() {
    return this.adaptadores.map((a) => {
      const ultima = this.ultimas.get(a.porta);
      return {
        porta: a.porta,
        adaptador: a.adaptador,
        estado: (ultima && !ultima.ok ? 'erro' : a.tipo) as EstadoDoAdaptador,
        ...(a.observacao ? { observacao: a.observacao } : {}),
        ...(ultima ? { ultimaVerificacao: ultima } : {}),
      };
    });
  }

  async verificarTodos() {
    for (const a of this.adaptadores) {
      if (!a.verificar) continue;
      try {
        this.ultimas.set(a.porta, { em: this.agora(), ok: true, detalhe: await a.verificar() });
      } catch (e) {
        this.ultimas.set(a.porta, { em: this.agora(), ok: false, detalhe: detalheSeguro(e) });
      }
    }
    return this.estado();
  }
}

/** Detalhe de uma falha sem usuário, senha, host, IP nem URL de conexão, cortado em 120 caracteres. */
function detalheSeguro(e: unknown): string {
  const mensagem = semDadosDeConexao(e instanceof Error ? e.message : String(e));
  const codigo = (e as { code?: unknown } | null)?.code;
  const texto =
    typeof codigo === 'string' && !mensagem.includes(codigo) ? `${codigo}: ${mensagem}` : mensagem;
  return texto.slice(0, 120);
}

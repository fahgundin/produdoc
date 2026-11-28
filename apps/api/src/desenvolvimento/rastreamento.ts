import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { semDadosPessoais } from '../privacidade';

export { semDadosPessoais };

export interface Etapa {
  nome: string;
  duracaoMs: number;
  ok: boolean;
  erro?: string;
}

export interface Execucao {
  correlacao: string;
  descricao: string;
  inicio: Date;
  duracaoMs: number;
  ok: boolean;
  etapas: Etapa[];
  erro?: string;
  fichaId?: string;
  acao?: string;
}

/** O que cada execução em andamento carrega pelo `AsyncLocalStorage`. */
interface ContextoDaExecucao {
  correlacao: string;
  etapas: Etapa[];
}

const ehPromessa = (v: unknown): v is PromiseLike<unknown> =>
  typeof v === 'object' && v !== null && typeof (v as { then?: unknown }).then === 'function';

/**
 * Rastreamento das execuções do painel de debug. Só nomes de operação, duração e erro:
 * nunca argumentos (que trazem telefone, CPF e falas da família).
 */
export class Rastreador {
  private readonly contexto = new AsyncLocalStorage<ContextoDaExecucao>();
  private readonly recentes: Execucao[] = [];

  constructor(
    private readonly agora: () => Date,
    private readonly limite = 50,
  ) {}

  /** Correlação da execução em andamento (gerada no início dela), ou `undefined` fora de uma execução. */
  correlacaoAtual(): string | undefined {
    return this.contexto.getStore()?.correlacao;
  }

  /** Executa `fn` registrando as etapas feitas pelas portas rastreadas durante ela. */
  async executar<T>(
    descricao: string,
    fn: () => Promise<T>,
    resumir: (r: T) => {
      ok?: boolean;
      erro?: string;
      fichaId?: string;
      acao?: string;
    } = () => ({}),
  ): Promise<{ execucao: Execucao; resultado?: T }> {
    const etapas: Etapa[] = [];
    const correlacao = randomUUID();
    const inicio = this.agora();
    const t0 = performance.now();
    let resultado: T | undefined;
    let erro: string | undefined;
    try {
      resultado = await this.contexto.run({ correlacao, etapas }, fn);
    } catch (e) {
      erro = semDadosPessoais(e instanceof Error ? e.message : String(e));
    }
    const resumo = resultado !== undefined ? resumir(resultado) : {};
    const execucao: Execucao = {
      correlacao,
      descricao,
      inicio,
      duracaoMs: Math.round(performance.now() - t0),
      etapas,
      ok: !erro && resumo.ok !== false && etapas.every((e) => e.ok),
      ...(erro || resumo.erro ? { erro: erro ?? semDadosPessoais(resumo.erro!) } : {}),
      ...(resumo.fichaId ? { fichaId: resumo.fichaId } : {}),
      ...(resumo.acao ? { acao: resumo.acao } : {}),
    };
    this.recentes.unshift(execucao);
    this.recentes.length = Math.min(this.recentes.length, this.limite);
    return { execucao, ...(resultado !== undefined ? { resultado } : {}) };
  }

  execucoes(): Execucao[] {
    return [...this.recentes];
  }

  /**
   * Embrulha uma porta: cada método chamado dentro de `executar` vira uma etapa `porta.metodo`.
   * Métodos síncronos continuam síncronos: só o que devolve uma Promise é aguardado.
   */
  rastrear<T extends object>(porta: string, alvo: T): T {
    return new Proxy(alvo, {
      get: (obj, prop, receptor) => {
        const valor = Reflect.get(obj, prop, receptor) as unknown;
        if (typeof valor !== 'function' || typeof prop !== 'string') return valor;
        return (...args: unknown[]) => {
          const etapas = this.contexto.getStore()?.etapas;
          const t0 = performance.now();
          const registrar = (erro?: unknown) =>
            etapas?.push({
              nome: `${porta}.${prop}`,
              duracaoMs: Math.round(performance.now() - t0),
              ...(erro === undefined
                ? { ok: true }
                : {
                    ok: false,
                    erro: semDadosPessoais(erro instanceof Error ? erro.message : String(erro)),
                  }),
            });
          let retorno: unknown;
          try {
            retorno = (valor as (...a: unknown[]) => unknown).apply(obj, args);
          } catch (e) {
            registrar(e ?? 'erro');
            throw e;
          }
          if (!ehPromessa(retorno)) {
            registrar();
            return retorno;
          }
          return Promise.resolve(retorno).then(
            (r) => {
              registrar();
              return r;
            },
            (e: unknown) => {
              registrar(e ?? 'erro');
              throw e;
            },
          );
        };
      },
    });
  }
}

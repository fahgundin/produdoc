import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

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

/** Tira do texto sequências longas de dígitos (telefone, CPF) antes de mostrar em diagnóstico. */
export const semDadosPessoais = (texto: string) => texto.replace(/\d[\d.\-\s]{6,}\d/g, '***');

/**
 * Rastreamento das execuções do painel de debug. Só nomes de operação, duração e erro:
 * nunca argumentos (que trazem telefone, CPF e falas da família).
 */
export class Rastreador {
  private readonly contexto = new AsyncLocalStorage<Etapa[]>();
  private readonly recentes: Execucao[] = [];

  constructor(
    private readonly limite = 50,
    private readonly agora = () => new Date(),
  ) {}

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
    const inicio = this.agora();
    const t0 = performance.now();
    let resultado: T | undefined;
    let erro: string | undefined;
    try {
      resultado = await this.contexto.run(etapas, fn);
    } catch (e) {
      erro = semDadosPessoais(e instanceof Error ? e.message : String(e));
    }
    const resumo = resultado !== undefined ? resumir(resultado) : {};
    const execucao: Execucao = {
      correlacao: randomUUID(),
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

  /** Embrulha uma porta: cada método chamado dentro de `executar` vira uma etapa `porta.metodo`. */
  rastrear<T extends object>(porta: string, alvo: T): T {
    return new Proxy(alvo, {
      get: (obj, prop, receptor) => {
        const valor = Reflect.get(obj, prop, receptor) as unknown;
        if (typeof valor !== 'function' || typeof prop !== 'string') return valor;
        return async (...args: unknown[]) => {
          const etapas = this.contexto.getStore();
          const t0 = performance.now();
          try {
            const r: unknown = await (valor as (...a: unknown[]) => unknown).apply(obj, args);
            etapas?.push({
              nome: `${porta}.${prop}`,
              duracaoMs: Math.round(performance.now() - t0),
              ok: true,
            });
            return r;
          } catch (e) {
            etapas?.push({
              nome: `${porta}.${prop}`,
              duracaoMs: Math.round(performance.now() - t0),
              ok: false,
              erro: semDadosPessoais(e instanceof Error ? e.message : String(e)),
            });
            throw e;
          }
        };
      },
    });
  }
}

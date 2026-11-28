import { stat } from 'node:fs/promises';
import {
  ErroDeAplicacao,
  type ConsultaDeEmbargos,
  type ResultadoDaConsultaDeEmbargos,
} from '@produdoc/aplicacao';
import { dataNoFuturo, idadeDaBaseEmDias, lerBase, type TermoIndexado } from './base';

interface BaseCarregada {
  dataDaBase: string;
  porDocumento: Map<string, TermoIndexado[]>;
  modificadoEm: number;
}

/** Resultado de uma tentativa de carga: o motivo, para quem chama poder logar (sem CPF). */
export type MotivoDaCarga =
  'ausente' | 'ilegivel' | 'corrompida' | 'data-futura' | 'inalterada' | 'recarregada';

/** Limite padrão da idade da base: sem limite explícito, nunca vale base de qualquer idade. */
export const IDADE_MAXIMA_PADRAO_DIAS = 30;

export interface OpcoesDaConsultaDeEmbargos {
  /** Base mais velha que isso (pela `dataDaBase`) responde `BASE_DE_EMBARGOS_DESATUALIZADA`. Padrão: 30. */
  idadeMaximaDias?: number;
  /** Relógio injetável (testes). Padrão: agora. */
  agora?: () => Date;
}

/**
 * Consulta de embargos do Ibama sobre a base indexada em arquivo (gerada por `embargos:atualizar`).
 * A base fica em memória, indexada por documento; consultar não toca em disco nem na rede.
 * A carga é periódica: `recarregarSeMudou` é chamado por um temporizador na subida da API.
 */
export class ConsultaDeEmbargosEmArquivo implements ConsultaDeEmbargos {
  private base: BaseCarregada | undefined;
  private emAndamento: Promise<MotivoDaCarga> | undefined;
  private ultimoMotivo: MotivoDaCarga | undefined;

  constructor(
    private readonly caminho: string,
    private readonly opcoes: OpcoesDaConsultaDeEmbargos = {},
  ) {}

  /**
   * Recarrega se o arquivo mudou. Ausente ou corrompido mantém a base anterior (e diz qual dos dois foi).
   * Duas chamadas simultâneas compartilham a mesma carga.
   */
  recarregarSeMudou(): Promise<MotivoDaCarga> {
    this.emAndamento ??= this.carregar()
      .then((motivo) => (this.ultimoMotivo = motivo))
      .finally(() => {
        this.emAndamento = undefined;
      });
    return this.emAndamento;
  }

  private agora(): Date {
    return this.opcoes.agora?.() ?? new Date();
  }

  private async carregar(): Promise<MotivoDaCarga> {
    let mtimeMs: number;
    try {
      ({ mtimeMs } = await stat(this.caminho));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return 'ausente';
      return 'ilegivel';
    }
    if (this.base && this.base.modificadoEm === mtimeMs) return 'inalterada';
    try {
      const lida = await lerBase(this.caminho);
      // Data futura num arquivo novo: recusa e mantém a base anterior (como o arquivo corrompido).
      if (dataNoFuturo(lida.dataDaBase, this.agora())) return 'data-futura';
      const porDocumento = new Map<string, TermoIndexado[]>();
      for (const t of lida.termos) {
        const lista = porDocumento.get(t.documento);
        if (lista) lista.push(t);
        else porDocumento.set(t.documento, [t]);
      }
      this.base = { dataDaBase: lida.dataDaBase, porDocumento, modificadoEm: mtimeMs };
      return 'recarregada';
    } catch (erro) {
      // Erro do sistema de arquivos (permissão, é uma pasta...) não é arquivo corrompido.
      return typeof (erro as NodeJS.ErrnoException).code === 'string' ? 'ilegivel' : 'corrompida';
    }
  }

  /** Mensagem de por que a base não está disponível (sem CPF). */
  private semBase(): ErroDeAplicacao {
    const mensagens: Partial<Record<MotivoDaCarga, string>> = {
      'data-futura':
        'A data da base de embargos do Ibama está no futuro. Gere-a de novo com "pnpm --filter @produdoc/api embargos:atualizar".',
      corrompida:
        'A base de embargos do Ibama está corrompida. Gere-a de novo com "pnpm --filter @produdoc/api embargos:atualizar".',
      ilegivel:
        'Não foi possível ler o arquivo da base de embargos do Ibama (permissão ou caminho). Confira EMBARGOS_BASE_ARQUIVO e as permissões.',
    };
    return new ErroDeAplicacao(
      'BASE_DE_EMBARGOS_INDISPONIVEL',
      (this.ultimoMotivo && mensagens[this.ultimoMotivo]) ||
        'A base de embargos do Ibama ainda não foi carregada. Rode "pnpm --filter @produdoc/api embargos:atualizar".',
    );
  }

  async consultarPorCpf(cpf: string): Promise<ResultadoDaConsultaDeEmbargos> {
    if (!this.base) await this.recarregarSeMudou();
    if (!this.base) throw this.semBase();
    const agora = this.agora();
    const idade = idadeDaBaseEmDias(this.base.dataDaBase, agora);
    // `lerBase` já recusa data inválida; aqui cobre o relógio que anda e a base futura em memória.
    if (dataNoFuturo(this.base.dataDaBase, agora)) {
      throw new ErroDeAplicacao(
        'BASE_DE_EMBARGOS_INDISPONIVEL',
        'A data da base de embargos do Ibama é inválida ou está no futuro. Gere-a de novo com "pnpm --filter @produdoc/api embargos:atualizar".',
      );
    }
    const limite = this.opcoes.idadeMaximaDias ?? IDADE_MAXIMA_PADRAO_DIAS;
    if (idade > limite) {
      throw new ErroDeAplicacao(
        'BASE_DE_EMBARGOS_DESATUALIZADA',
        `A base de embargos do Ibama é de ${this.base.dataDaBase} (${idade} dias; o limite é ${limite}). Atualize com "pnpm --filter @produdoc/api embargos:atualizar".`,
      );
    }
    const termos = (this.base.porDocumento.get(cpf.replace(/\D/g, '')) ?? []).map((t) => ({
      numero: t.numero,
      ...(t.data ? { data: t.data } : {}),
      ...(t.uf ? { uf: t.uf } : {}),
      ...(t.municipio ? { municipio: t.municipio } : {}),
    }));
    return { dataDaBase: this.base.dataDaBase, termos };
  }
}

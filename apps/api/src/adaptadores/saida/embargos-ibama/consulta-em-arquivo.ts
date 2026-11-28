import { stat } from 'node:fs/promises';
import {
  ErroDeAplicacao,
  type ConsultaDeEmbargos,
  type ResultadoDaConsultaDeEmbargos,
} from '@produdoc/aplicacao';
import { lerBase, type TermoIndexado } from './base';

interface BaseCarregada {
  dataDaBase: string;
  porDocumento: Map<string, TermoIndexado[]>;
  modificadoEm: number;
}

/**
 * Consulta de embargos do Ibama sobre a base indexada em arquivo (gerada por `embargos:atualizar`).
 * A base fica em memória, indexada por documento; consultar não toca em disco nem na rede.
 * A carga é periódica: `recarregarSeMudou` é chamado por um temporizador na subida da API.
 */
export class ConsultaDeEmbargosEmArquivo implements ConsultaDeEmbargos {
  private base: BaseCarregada | undefined;

  constructor(private readonly caminho: string) {}

  /** Recarrega se o arquivo mudou. Arquivo ausente ou corrompido mantém a base anterior. */
  async recarregarSeMudou(): Promise<boolean> {
    try {
      const { mtimeMs } = await stat(this.caminho);
      if (this.base && this.base.modificadoEm === mtimeMs) return false;
      const lida = await lerBase(this.caminho);
      const porDocumento = new Map<string, TermoIndexado[]>();
      for (const t of lida.termos) {
        const lista = porDocumento.get(t.documento);
        if (lista) lista.push(t);
        else porDocumento.set(t.documento, [t]);
      }
      this.base = { dataDaBase: lida.dataDaBase, porDocumento, modificadoEm: mtimeMs };
      return true;
    } catch {
      return false;
    }
  }

  async consultarPorCpf(cpf: string): Promise<ResultadoDaConsultaDeEmbargos> {
    if (!this.base) await this.recarregarSeMudou();
    if (!this.base) {
      throw new ErroDeAplicacao(
        'BASE_DE_EMBARGOS_INDISPONIVEL',
        'A base de embargos do Ibama ainda não foi carregada. Rode "pnpm --filter @produdoc/api embargos:atualizar".',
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

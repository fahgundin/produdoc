import { exportacaoDaFicha, FUSO_DO_PROJETO } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import type { FormatoDeExportacao, GeradorDeExportacao } from '../portas/gerador-de-exportacao';
import type { Relogio } from '../portas/relogio';

/** AAAA-MM-DD no fuso do projeto. */
const dia = (data: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_DO_PROJETO }).format(data);

/**
 * Exporta a ficha para o intermediário usar no cadastro da instituição (#22). É um acesso à ficha:
 * mesma visibilidade e mesma trilha da consulta.
 */
export class ExportarFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly geradores: Record<FormatoDeExportacao, GeradorDeExportacao>,
    private readonly relogio: Relogio,
  ) {}

  async executar(ator: Ator, fichaId: string, formato: FormatoDeExportacao) {
    const ficha = await this.acesso.abrir(ator, fichaId, 'visualizou');
    const agora = this.relogio.agora();
    return {
      conteudo: await this.geradores[formato].gerar(exportacaoDaFicha(ficha, agora)),
      /** Sem dado pessoal: o id da ficha distingue os arquivos de famílias diferentes. */
      nomeDoArquivo: `ficha-cadastral-${ficha.id.replace(/[^\w-]/g, '')}-${dia(agora)}.${formato}`,
    };
  }
}

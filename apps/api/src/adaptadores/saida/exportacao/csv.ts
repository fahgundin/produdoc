import type { GeradorDeExportacao } from '@produdoc/aplicacao';
import { COLUNAS_DO_CSV_DA_FICHA } from '@produdoc/contratos';
import type { FichaParaExportacao } from '@produdoc/dominio';
import { dataEHora, secoesDaFicha } from './conteudo';

/** Controles que não são tab nem quebra de linha: somem antes de procurar fórmula. */
const CONTROLES = /(?![\t\r\n])\p{Cc}/gu;
/**
 * Começo que uma planilha lê como fórmula (OWASP, "CSV injection"): = + - @ (também em largura
 * total, e depois de espaços), tab ou quebra de linha. Muito texto aqui vem do agricultor.
 */
const FORMULA = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/;

const celula = (texto = '') => {
  const limpo = texto.replace(CONTROLES, '');
  const seguro = FORMULA.test(limpo) ? `'${limpo}` : limpo;
  return `"${seguro.replaceAll('"', '""')}"`;
};

/**
 * CSV para o Excel em pt-BR: UTF-8 com BOM, `;` como separador, CRLF e todos os campos entre aspas.
 * Colunas em docs/contratos/README.md.
 */
export class GeradorDeCsv implements GeradorDeExportacao {
  async gerar(ficha: FichaParaExportacao): Promise<Uint8Array> {
    const linhas: (string | undefined)[][] = [
      [...COLUNAS_DO_CSV_DA_FICHA],
      ...secoesDaFicha(ficha).flatMap((s) =>
        s.linhas.map((l) => [
          s.titulo,
          l.grupo,
          l.campo,
          l.valor,
          l.situacao,
          l.orgaoEmissor,
          l.observacao,
        ]),
      ),
      ['Exportação', '', 'Data e hora (horário de Cuiabá)', dataEHora(ficha.geradaEm), '', '', ''],
    ];
    const texto = linhas.map((l) => `${l.map(celula).join(';')}\r\n`).join('');
    return new TextEncoder().encode(`\uFEFF${texto}`);
  }
}

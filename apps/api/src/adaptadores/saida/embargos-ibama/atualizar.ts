import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { ReadableStream as FluxoWeb } from 'node:stream/web';
import { dataDaBaseValida, dataNoFuturo, gravarBase } from './base';

export { dataDaBaseValida };
import { registrosCsv } from './csv';
import { dataLegivel, indexarTermos } from './indexar';

/** Arquivo oficial dos dados abertos (Ibama, "Fiscalização – Termo de Embargo"), ~215 MB. */
export const URL_DOS_TERMOS_DE_EMBARGO =
  'https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/TERMOS_DE_EMBARGO/TERMO_EMBARGO/termo_de_embargo.csv';

export type OrigemDosTermos = { url: string; fetch?: typeof fetch } | { arquivo: string };

export interface OpcoesDeAtualizacao {
  origem: OrigemDosTermos;
  /** Onde gravar a base indexada. */
  destino: string;
  /** `AAAA-MM-DD`. Padrão: `ULTIMA_ATUALIZACAO_RELATORIO` do CSV; sem ela, `Last-Modified` ou a modificação do arquivo. */
  dataDaBase?: string;
  /** Relógio injetável (testes). Padrão: agora. A data da base não pode estar no futuro. */
  agora?: () => Date;
}

const dia = (data: Date) => data.toISOString().slice(0, 10);

/**
 * Carga da base: lê o CSV do Ibama (baixado em fluxo, sem guardar o bruto em disco, ou de um arquivo
 * local), indexa só o necessário e grava a base de forma atômica. Erro no meio não altera a base atual.
 */
export async function atualizarBaseDeEmbargos(
  opcoes: OpcoesDeAtualizacao,
): Promise<{ dataDaBase: string; termos: number }> {
  let fonte: AsyncIterable<string | Uint8Array>;
  let dataDaBase = opcoes.dataDaBase;
  if (dataDaBase !== undefined && !dataDaBaseValida(dataDaBase)) {
    throw new Error(`Data da base inválida: "${dataDaBase}" (use AAAA-MM-DD)`);
  }
  const explicita = dataDaBase;
  const agora = opcoes.agora?.() ?? new Date();
  const recusarFutura = (data: string) => {
    if (dataNoFuturo(data, agora)) {
      throw new Error(`Data da base futura: "${data}" (hoje é ${dia(agora)}). Base recusada.`);
    }
  };
  if (explicita) recusarFutura(explicita);

  if ('arquivo' in opcoes.origem) {
    dataDaBase ??= dia((await stat(opcoes.origem.arquivo)).mtime);
    fonte = createReadStream(opcoes.origem.arquivo);
  } else {
    const buscar = opcoes.origem.fetch ?? fetch;
    const resposta = await buscar(opcoes.origem.url);
    if (!resposta.ok || !resposta.body) {
      throw new Error(`Download da base do Ibama falhou: HTTP ${resposta.status}`);
    }
    const modificado = resposta.headers.get('last-modified');
    dataDaBase ??=
      modificado && !Number.isNaN(Date.parse(modificado))
        ? dia(new Date(modificado))
        : dia(new Date());
    fonte = Readable.fromWeb(resposta.body as FluxoWeb<Uint8Array>);
  }

  // A fonte melhor é o próprio CSV (`ULTIMA_ATUALIZACAO_RELATORIO`); a explícita vence, o resto é reserva.
  let doRelatorio: string | undefined;
  const registros = (async function* () {
    let primeiro = true;
    for await (const r of registrosCsv(fonte)) {
      // De propósito só o primeiro registro: a data limite da indexação é uma só, a mesma da base gravada.
      if (primeiro && r.ULTIMA_ATUALIZACAO_RELATORIO) {
        const d = dataLegivel(r.ULTIMA_ATUALIZACAO_RELATORIO);
        if (d && dataDaBaseValida(d)) doRelatorio = d;
      }
      primeiro = false;
      yield r;
    }
  })();
  const reserva = dataDaBase;
  const termos = await indexarTermos(registros, () => explicita ?? doRelatorio ?? reserva);
  dataDaBase = explicita ?? doRelatorio ?? reserva;
  recusarFutura(dataDaBase);
  if (termos.length === 0) {
    throw new Error('A base do Ibama veio sem nenhum termo ativo: arquivo recusado');
  }
  await gravarBase(opcoes.destino, {
    versao: 1,
    dataDaBase,
    geradaEm: new Date().toISOString(),
    termos,
  });
  return { dataDaBase, termos: termos.length };
}

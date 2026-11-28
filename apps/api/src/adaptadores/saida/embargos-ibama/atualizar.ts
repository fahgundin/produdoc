import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import type { ReadableStream as FluxoWeb } from 'node:stream/web';
import { gravarBase } from './base';
import { registrosCsv } from './csv';
import { indexarTermos } from './indexar';

/** Arquivo oficial dos dados abertos (Ibama, "Fiscalização – Termo de Embargo"), ~215 MB. */
export const URL_DOS_TERMOS_DE_EMBARGO =
  'https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/TERMOS_DE_EMBARGO/TERMO_EMBARGO/termo_de_embargo.csv';

export type OrigemDosTermos = { url: string; fetch?: typeof fetch } | { arquivo: string };

export interface OpcoesDeAtualizacao {
  origem: OrigemDosTermos;
  /** Onde gravar a base indexada. */
  destino: string;
  /** `AAAA-MM-DD`. Padrão: `Last-Modified` do download, ou a data de modificação do arquivo local. */
  dataDaBase?: string;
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

  const termos = await indexarTermos(registrosCsv(fonte), dataDaBase);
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

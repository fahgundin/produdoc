import { writeFile } from 'node:fs/promises';
import {
  TAMANHO_MAXIMO_DO_ARQUIVO,
  type ArmazemDeMidia,
  type ArquivoRecebido,
} from '@produdoc/aplicacao';
import { caminhoDoAudio } from './audios-locais';

export interface ConfigDoArmazem {
  url: string;
  apiKey: string;
  instancia: string;
  pastaDeAudios: string;
  /** Sem ela, foto e PDF não são recebidos. */
  pastaDeDocumentos?: string;
  prazoMs?: number;
}

/** A extensão vem do conteúdo, nunca do que o remetente declarou. */
function extensaoDe(dados: Buffer): string | undefined {
  const comeca = (hex: string) => dados.subarray(0, hex.length / 2).toString('hex') === hex;
  if (comeca('ffd8ff')) return 'jpg';
  if (comeca('89504e470d0a1a0a')) return 'png';
  if (comeca('255044462d')) return 'pdf';
  return undefined;
}

/** Corpo em base64 de um áudio de uns 15 MB: muito acima de uma mensagem de voz. */
const TAMANHO_MAXIMO_DO_BASE64 = 20_000_000;

/**
 * Baixa o áudio por `getBase64FromMediaMessage` e salva como `<id>.ogg` (a retenção só apaga extensões
 * de áudio). Exige o salvamento de mensagens ligado na Evolution. Erros não trazem conteúdo.
 */
export class ArmazemDeMidiaEvolution implements ArmazemDeMidia {
  constructor(private readonly config: ConfigDoArmazem) {}

  async baixarAudio(idDaMensagem: string): Promise<string> {
    const referencia = `${idDaMensagem}.ogg`;
    const destino = caminhoDoAudio(this.config.pastaDeAudios, referencia);
    await writeFile(destino, await this.baixar(idDaMensagem), { mode: 0o600 });
    return referencia;
  }

  async baixarArquivo(idDaMensagem: string): Promise<ArquivoRecebido> {
    const pasta = this.config.pastaDeDocumentos;
    if (!pasta) throw new Error('recebimento de documentos não configurado');
    caminhoDoAudio(pasta, idDaMensagem); // recusa ids que saiam da pasta, antes de baixar
    const dados = await this.baixar(idDaMensagem);
    if (dados.length > TAMANHO_MAXIMO_DO_ARQUIVO) return { recusado: 'grande-demais' };
    const extensao = extensaoDe(dados);
    if (!extensao) return { recusado: 'formato-nao-aceito' };
    const referencia = `${idDaMensagem}.${extensao}`;
    await writeFile(caminhoDoAudio(pasta, referencia), dados, { mode: 0o600 });
    return { referencia };
  }

  private async baixar(idDaMensagem: string): Promise<Buffer> {
    const raiz = this.config.url.replace(/\/+$/, '');
    const resposta = await fetch(
      `${raiz}/chat/getBase64FromMediaMessage/${encodeURIComponent(this.config.instancia)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: this.config.apiKey },
        body: JSON.stringify({ message: { key: { id: idDaMensagem } } }),
        // O webhook atende em fila única: um download preso seguraria as próximas mensagens.
        signal: AbortSignal.timeout(this.config.prazoMs ?? 30_000),
      },
    );
    if (!resposta.ok) {
      await resposta.body?.cancel();
      throw new Error(`Evolution respondeu HTTP ${resposta.status}`);
    }
    const { base64 } = (await resposta.json()) as { base64?: unknown };
    if (typeof base64 !== 'string' || !base64 || base64.length > TAMANHO_MAXIMO_DO_BASE64) {
      throw new Error('mídia ausente ou grande demais');
    }
    return Buffer.from(base64, 'base64');
  }
}

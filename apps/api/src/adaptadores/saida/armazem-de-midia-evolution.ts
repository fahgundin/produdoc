import { writeFile } from 'node:fs/promises';
import type { ArmazemDeMidia } from '@produdoc/aplicacao';
import { caminhoDoAudio } from './audios-locais';

export interface ConfigDoArmazem {
  url: string;
  apiKey: string;
  instancia: string;
  pastaDeAudios: string;
  prazoMs?: number;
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
    await writeFile(destino, Buffer.from(base64, 'base64'), { mode: 0o600 });
    return referencia;
  }
}

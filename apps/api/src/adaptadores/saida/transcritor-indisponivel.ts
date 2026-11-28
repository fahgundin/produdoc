import type { Transcricao, Transcritor } from '@produdoc/aplicacao';

/** Sem serviço configurado: toda transcrição falha e o agricultor é convidado a escrever. */
export class TranscritorIndisponivel implements Transcritor {
  async transcrever(): Promise<Transcricao> {
    throw new Error('transcrição não configurada (veja docs/integracoes/transcricao.md)');
  }
}

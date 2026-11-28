import type { Transcritor } from '@produdoc/aplicacao';

/** Enquanto não houver serviço de transcrição, o áudio vira um texto neutro e segue para atendimento. */
export class TranscritorIndisponivel implements Transcritor {
  async transcrever(): Promise<string> {
    return '[áudio recebido — transcrição ainda não disponível]';
  }
}

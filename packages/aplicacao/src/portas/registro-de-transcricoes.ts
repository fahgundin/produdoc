import type { Transcricao } from './transcritor';

export interface TranscricaoRegistrada extends Transcricao {
  fichaId: string;
  referenciaDoAudio: string;
  em: Date;
}

/** Porta de saída: guarda as transcrições (rascunho) de cada ficha, na ordem em que chegaram. */
export interface RegistroDeTranscricoes {
  salvar(transcricao: TranscricaoRegistrada): Promise<void>;
  listarPorFicha(fichaId: string): Promise<TranscricaoRegistrada[]>;
}

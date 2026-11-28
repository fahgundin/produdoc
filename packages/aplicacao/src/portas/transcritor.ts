export interface Transcricao {
  texto: string;
  /** Confiança média do reconhecimento, de 0 a 1. Não mede se o texto está certo. */
  confianca: number;
}

/**
 * Porta de saída: transforma áudio do agricultor em texto.
 * `referenciaDoAudio` identifica um áudio já baixado. Se não conseguir transcrever, rejeita a promessa.
 * O texto transcrito é sempre RASCUNHO: nunca vai para documento sem confirmação humana (PROJETO.md, fricção 12).
 */
export interface Transcritor {
  transcrever(referenciaDoAudio: string): Promise<Transcricao>;
}

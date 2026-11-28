/**
 * Porta de saída: transforma áudio do agricultor em texto.
 * O texto transcrito é sempre RASCUNHO: nunca vai para documento sem confirmação humana (PROJETO.md, fricção 12).
 */
export interface Transcritor {
  transcrever(referenciaDoAudio: string): Promise<string>;
}

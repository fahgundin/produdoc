/**
 * Porta de saída: apaga na hora um áudio que não pode ser guardado (falta de consentimento, #9).
 * Não falha se o áudio já não existir.
 */
export interface DescarteDeAudio {
  descartar(referenciaDoAudio: string): Promise<void>;
}

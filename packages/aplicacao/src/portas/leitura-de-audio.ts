/** Entrega o áudio retido pela sua referência interna, ou undefined quando indisponível. */
export interface LeituraDeAudio {
  ler(referencia: string): Promise<Uint8Array | undefined>;
}

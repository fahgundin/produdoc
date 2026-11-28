/**
 * Porta de saída: traz a mídia recebida pelo WhatsApp para a máquina (#42).
 * `baixarAudio` recebe o id da mensagem e devolve a referência do arquivo salvo; rejeita se não baixar.
 */
export interface ArmazemDeMidia {
  baixarAudio(idDaMensagem: string): Promise<string>;
}

/** Sem WhatsApp real (console, debug, arquivos postos à mão): o id já é a referência. */
export const SEM_DOWNLOAD: ArmazemDeMidia = {
  baixarAudio: async (idDaMensagem) => idDaMensagem,
};

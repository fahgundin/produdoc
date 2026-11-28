/**
 * Porta de saída: traz a mídia recebida pelo WhatsApp para a máquina (#42).
 * `baixarAudio` recebe o id da mensagem e devolve a referência do arquivo salvo; rejeita se não baixar.
 */
export type ArquivoRecebido =
  { referencia: string } | { recusado: 'grande-demais' | 'formato-nao-aceito' };

export const TAMANHO_MAXIMO_DO_ARQUIVO = 10 * 1024 * 1024;

export interface ArmazemDeMidia {
  /** Foto ou PDF de até 10 MB. Rejeita se não conseguir baixar. */
  baixarArquivo(idDaMensagem: string): Promise<ArquivoRecebido>;
  baixarAudio(idDaMensagem: string): Promise<string>;
}

/** Sem WhatsApp real (console, debug, arquivos postos à mão): o id já é a referência. */
export const SEM_DOWNLOAD: ArmazemDeMidia = {
  baixarAudio: async (idDaMensagem) => idDaMensagem,
  baixarArquivo: async (idDaMensagem) => ({ referencia: idDaMensagem }),
};

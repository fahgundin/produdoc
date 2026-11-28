import type { TipoDeDocumento } from '@produdoc/dominio';

/**
 * Porta de saída: diz qual documento parece estar num arquivo recebido. É só uma SUGESTÃO: quem confere
 * é uma pessoa. Devolve `undefined` quando não reconhece ou não consegue ler.
 */
export interface LeitorDeDocumento {
  identificar(referencia: string): Promise<TipoDeDocumento | undefined>;
}

export const SEM_LEITOR: LeitorDeDocumento = { identificar: async () => undefined };

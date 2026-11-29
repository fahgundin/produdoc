import type { FichaParaExportacao } from '@produdoc/dominio';

export const FORMATOS_DE_EXPORTACAO = ['pdf', 'csv'] as const;
export type FormatoDeExportacao = (typeof FORMATOS_DE_EXPORTACAO)[number];

/**
 * Porta de saída: transforma o conteúdo exportável da ficha num arquivo (um adaptador por formato).
 * Garante: o arquivo só traz o que recebeu (o domínio já tirou o que não pode sair); texto que o
 * formato não representa (ex.: emoji) não derruba nem corrompe o arquivo; nada é guardado nem logado.
 */
export interface GeradorDeExportacao {
  gerar(ficha: FichaParaExportacao): Promise<Uint8Array>;
}

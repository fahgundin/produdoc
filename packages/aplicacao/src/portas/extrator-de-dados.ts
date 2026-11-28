import type { EntradaDoCampo, NomeDoCampo } from '@produdoc/dominio';

/** Um valor sugerido para um campo, com a confiança e o trecho da fala que o justifica. */
export type SugestaoDeCampo = {
  [C in NomeDoCampo]: {
    campo: C;
    valor: EntradaDoCampo[C];
    /** De 0 (chute) a 1 (certeza). */
    confianca: number;
    /** Trecho da fala do agricultor que sustenta o valor. */
    trecho: string;
  };
}[NomeDoCampo];

export interface ResultadoDaExtracao {
  sugestoes: SugestaoDeCampo[];
  /** Campos que o agricultor disse não saber; não viram dado. */
  naoSabe: NomeDoCampo[];
}

/**
 * Porta de saída: lê o que o agricultor contou (texto ou transcrição de áudio) e sugere valores para
 * os campos cadastrais ainda vazios.
 * Garante: só devolve campos pedidos em `camposVazios`; nunca inventa valor (sem base na fala, não
 * sugere); toda sugestão traz confiança e trecho. Não grava nada: o resultado é rascunho e quem
 * decide o que entra na ficha é o caso de uso. Só recebe a fala e os nomes dos campos: nunca CPF,
 * telefone ou nome do agricultor.
 */
export interface ExtratorDeDados {
  extrair(transcricao: string, camposVazios: readonly NomeDoCampo[]): Promise<ResultadoDaExtracao>;
}

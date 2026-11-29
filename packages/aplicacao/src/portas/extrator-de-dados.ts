import type { EntradaDoCampo, FichaFamilia, NomeDoCampo } from '@produdoc/dominio';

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
 * decide o que entra na ficha é o caso de uso. Recebe só a fala e os nomes dos campos (nunca o CPF,
 * o telefone ou o nome cadastrado na ficha), mas a fala pode citar nomes de pessoas e lugares:
 * adaptador que a envia a terceiros precisa de consentimento (#9) e deve dizer o que omite.
 * `perguntado`: o campo que acabou de ser perguntado; o adaptador pode ler a resposta curta ("dez",
 * "Santa Luzia") como o valor dele. Quem não sabe fazer isso ignora o parâmetro.
 * Um campo não entra nas sugestões e em `naoSabe` ao mesmo tempo; se entrar, "não sei" prevalece.
 */
export interface ExtratorDeDados {
  extrair(
    transcricao: string,
    camposVazios: readonly NomeDoCampo[],
    perguntado?: NomeDoCampo,
  ): Promise<ResultadoDaExtracao>;
}

/**
 * Porta de saída: decide se a fala de uma ficha pode ir a um extrator EXTERNO (provedor de terceiros).
 * Garante: não lê nem grava nada; `false` (ou erro) significa "use só o extrator local". Existe porque
 * a fala sai da nossa infraestrutura e o consentimento registrado (#9) ainda não existe.
 */
export interface PoliticaDeExtracaoExterna {
  permite(ficha: FichaFamilia): boolean;
}

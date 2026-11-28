export const INTENCOES = [
  'consultar-caf',
  'fazer-caf',
  'consultar-car',
  'fazer-car',
  'ajuda',
] as const;
export type Intencao = (typeof INTENCOES)[number];

/**
 * Porta de saída: o que o agricultor quer, dentro de uma lista fechada (#101, ADR 0015).
 * Só classifica: nunca escreve resposta nem altera dados. `undefined` quando não der para saber.
 * Pode rejeitar a promessa; quem chama segue o atendimento sem a intenção. A fala não pode sair da
 * máquina (o consentimento não cobre outro destino).
 */
export interface ClassificadorDeIntencao {
  classificar(texto: string): Promise<Intencao | undefined>;
}

export const SEM_CLASSIFICADOR: ClassificadorDeIntencao = { classificar: async () => undefined };

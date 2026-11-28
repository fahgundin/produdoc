/** Quantas vezes e com que espera se tenta de novo (entrada e saída do WhatsApp, #47). */
export interface PoliticaDeTentativas {
  /** Total de tentativas, a primeira inclusive. */
  maxTentativas: number;
  /** Espera depois da 1ª falha; dobra a cada nova falha. */
  intervaloBaseMs: number;
  intervaloMaximoMs: number;
  /** Item `em-processamento` há mais que isto é tido como interrompido (reinício). */
  travaMs: number;
}

export const POLITICA_PADRAO_DE_TENTATIVAS: PoliticaDeTentativas = {
  maxTentativas: 5,
  intervaloBaseMs: 30_000,
  intervaloMaximoMs: 30 * 60_000,
  travaMs: 5 * 60_000,
};

/** Quando tentar de novo depois da `tentativa`-ésima falha; `null` se acabaram as tentativas. */
export function proximaTentativa(
  politica: PoliticaDeTentativas,
  tentativa: number,
  agora: Date,
): Date | null {
  if (tentativa >= politica.maxTentativas) return null;
  const espera = Math.min(
    politica.intervaloBaseMs * 2 ** Math.max(0, tentativa - 1),
    politica.intervaloMaximoMs,
  );
  return new Date(agora.getTime() + espera);
}

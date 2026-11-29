const SIM = [
  'sim senhora?',
  'sim',
  'aceito',
  'confirmo',
  'confirmado',
  'positivo',
  'claro que sim',
  'claro',
  'com certeza',
  'uhum',
  'aham',
  'ahã',
  'pode ser',
  'pode',
  '(?:é )?isso(?: mesmo| a[ií])?',
  '(?:(?:t[aá]|est[aá]) )?(?:tudo )?(?:certo|certinho|correto)(?: mesmo)?',
  'exato',
  'exatamente',
].join('|');
const ERRADO = '(?:(?:o )?(?:nome|cpf|n[uú]mero) )?(?:(?:t[aá]|est[aá]) )?(?:tudo )?errado';
const NAO = [
  `n[aã]o (?:(?:t[aá]|est[aá]) )?(?:certo|correto)`,
  `n[aã]o,? ${ERRADO}`,
  ERRADO,
  'de jeito nenhum',
  'negativo',
  'n[aã]o',
].join('|');
/** A mensagem inteira, com uma ou mais formas repetidas. Pergunta ("?") não é resposta. */
const inteira = (formas: string) =>
  new RegExp(`^\\s*(?:${formas})(?:[\\s,.!;-]+(?:${formas}))*[\\s.!…]*$`, 'iu');
const E_SIM = inteira(SIM);
const E_NAO = inteira(NAO);

/**
 * Resposta falada ou escrita a "Está certo?". `undefined` quando não é inequívoca. Vale para
 * confirmar dados; o consentimento e a exclusão têm regra própria, mais estrita (LGPD).
 */
export function simOuNao(texto: string): 'sim' | 'nao' | undefined {
  if (E_NAO.test(texto)) return 'nao';
  return E_SIM.test(texto) ? 'sim' : undefined;
}

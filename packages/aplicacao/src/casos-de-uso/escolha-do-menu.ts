import type { Servico } from '@produdoc/dominio';

/** Na ordem do menu (`textoDoMenu`). */
const OPCOES: readonly Servico[] = ['consultar-caf', 'fazer-caf', 'consultar-car', 'fazer-car'];
const NUMEROS: Record<string, number> = { um: 1, dois: 2, três: 3, tres: 3, quatro: 4 };
const NUMERO =
  /^\s*(?:(?:é )?(?:a )?(?:op[cç][aã]o|n[uú]mero)\s*)?([1-4]|um|dois|tr[eê]s|quatro)[\s.,!)]*$/iu;
/** A transcrição troca "CAF" por "café" e "CAR" por "carro". */
export const CITA_CAF = /(?<![\p{L}])(caf|café|cafe|agricultura familiar)(?![\p{L}])/iu;
export const CITA_CAR = /(?<![\p{L}])(car|carro|ambiental)(?![\p{L}])/iu;
const CONSULTAR = /(?<![\p{L}])(consultar|consulta|ver|saber|conferir|olhar|situação)(?![\p{L}])/iu;
const FAZER = /(?<![\p{L}])(fazer|faço|tirar|emitir|criar|cadastrar)(?![\p{L}])/iu;
const NEGA = /(?<![\p{L}])n[aã]o(?![\p{L}])/iu;

/**
 * Resposta ao menu: o número (escrito ou falado) ou a frase da opção. Com negação, dois assuntos ou
 * dois verbos, devolve `undefined`: na dúvida, o menu é repetido.
 */
export function escolhaDoMenu(texto: string): Servico | undefined {
  const numero = NUMERO.exec(texto)?.[1]?.toLowerCase();
  if (numero) return OPCOES[(NUMEROS[numero] ?? Number(numero)) - 1];
  const [caf, car] = [CITA_CAF.test(texto), CITA_CAR.test(texto)];
  const [consultar, fazer] = [CONSULTAR.test(texto), FAZER.test(texto)];
  if (NEGA.test(texto) || caf === car || consultar === fazer) return undefined;
  return `${consultar ? 'consultar' : 'fazer'}-${caf ? 'caf' : 'car'}`;
}

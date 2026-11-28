/** Palavras que mostram que a frase não é um nome (saudação, resposta, pergunta, relato). */
const NAO_SAO_NOME = new Set(
  (
    'oi olá ola bom boa dia tarde noite tudo bem sim não nao quero queria preciso tenho tem ' +
    'sou estou como faz isso que qual quando onde obrigado obrigada ajuda certo ok eu meu ' +
    'minha nome é para por com sem falar mandar documento cpf rg cnh já ja'
  ).split(' '),
);
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
const APRESENTACAO =
  /^\s*(?:(?:o )?meu nome (?:completo )?[ée]|me chamo|eu sou|[ée])(?=\s)[\s,:]*/iu;

/**
 * Nome completo escrito ou falado ("me chamo José da Silva"). Devolve `undefined` quando a frase não
 * parece um nome: na dúvida, é melhor perguntar de novo. Exige pelo menos duas palavras.
 */
export function nomeCompletoNoTexto(texto: string): string | undefined {
  const palavras = texto
    .normalize('NFC')
    .replace(APRESENTACAO, '')
    .trim()
    .replace(/[.!,]+$/, '')
    .split(/\s+/);
  if (palavras.length < 2 || palavras.length > 8) return undefined;
  const ehNome = (p: string) => /^\p{L}[\p{L}'’-]*$/u.test(p) && !NAO_SAO_NOME.has(p.toLowerCase());
  const validas = palavras.every((p) => PARTICULAS.has(p.toLowerCase()) || ehNome(p));
  if (!validas || palavras.filter((p) => !PARTICULAS.has(p.toLowerCase())).length < 2) {
    return undefined;
  }
  return palavras
    .map((p) => p.toLowerCase())
    .map((p) => (PARTICULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

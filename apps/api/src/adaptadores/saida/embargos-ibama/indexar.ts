import type { TermoIndexado } from './base';

/** Status do formulário que tiram o termo da lista (mesma regra da pesquisa). */
const STATUS_INVALIDOS = new Set(['Cancelado', 'Excluído', 'Substituído por outro']);

export const dataLegivel = (texto: string): string | undefined => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(texto.trim());
  return m?.[1];
};

/** Colunas que a indexação lê. Sem qualquer uma delas a carga é recusada, em vez de errar em silêncio. */
export const COLUNAS_OBRIGATORIAS = [
  'CPF_CNPJ_EMBARGADO',
  'NUM_TAD',
  'SER_TAD',
  'DAT_EMBARGO',
  'SIT_CANCELADO',
  'DES_STATUS_FORMULARIO',
  'SIT_DESEMBARGO',
  'UF',
  'MUNICIPIO',
] as const;

function exigirColunas(registro: Record<string, string>) {
  const faltam = COLUNAS_OBRIGATORIAS.filter((c) => !(c in registro));
  if (faltam.length > 0) {
    throw new Error(
      `CSV do Ibama com formato inesperado: faltam as colunas ${faltam.join(', ')}. ` +
        'Carga recusada (sem elas, termos desembargados ou cancelados contariam como ativos).',
    );
  }
}

/**
 * Do CSV de termos de embargo do Ibama, fica só o que é preciso para a consulta.
 * Embargo ativo = não cancelado (`SIT_CANCELADO`), status válido e sem desembargo (`SIT_DESEMBARGO`).
 * Termo sem CPF/CNPJ não entra (não há como cruzar). Datas depois da data da base são erros de
 * digitação da fonte e saem do termo (o termo continua valendo).
 */
export async function indexarTermos(
  registros: AsyncIterable<Record<string, string>>,
  dataDaBase: string | (() => string),
): Promise<TermoIndexado[]> {
  const termos: TermoIndexado[] = [];
  const vistos = new Set<string>();
  let limite = '';
  let cabecalhoConferido = false;
  for await (const r of registros) {
    if (!cabecalhoConferido) {
      exigirColunas(r);
      cabecalhoConferido = true;
      limite = typeof dataDaBase === 'function' ? dataDaBase() : dataDaBase;
    }
    if (r.SIT_CANCELADO === 'S' || STATUS_INVALIDOS.has(r.DES_STATUS_FORMULARIO ?? '')) continue;
    if (r.SIT_DESEMBARGO === 'S') continue;
    const documento = (r.CPF_CNPJ_EMBARGADO ?? '').replace(/\D/g, '');
    if (documento.length !== 11 && documento.length !== 14) continue;
    const numeroBase = (r.NUM_TAD ?? '').trim();
    if (!numeroBase) continue;
    const serie = (r.SER_TAD ?? '').trim();
    const data = dataLegivel(r.DAT_EMBARGO ?? '');
    const uf = (r.UF ?? '').trim();
    const municipio = (r.MUNICIPIO ?? '').trim();
    const numero = serie ? `${numeroBase}-${serie}` : numeroBase;
    // A fonte repete pares documento+termo (na base real, 20): um só entra.
    if (vistos.has(`${documento}|${numero}`)) continue;
    vistos.add(`${documento}|${numero}`);
    termos.push({
      documento,
      numero,
      ...(data && data <= limite ? { data } : {}),
      ...(uf ? { uf } : {}),
      ...(municipio ? { municipio } : {}),
    });
  }
  return termos;
}

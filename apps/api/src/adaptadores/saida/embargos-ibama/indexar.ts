import type { TermoIndexado } from './base';

/** Status do formulário que tiram o termo da lista (mesma regra da pesquisa). */
const STATUS_INVALIDOS = new Set(['Cancelado', 'Excluído', 'Substituído por outro']);

const dataLegivel = (texto: string): string | undefined => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(texto.trim());
  return m?.[1];
};

/**
 * Do CSV de termos de embargo do Ibama, fica só o que é preciso para a consulta.
 * Embargo ativo = não cancelado (`SIT_CANCELADO`), status válido e sem desembargo (`SIT_DESEMBARGO`).
 * Termo sem CPF/CNPJ não entra (não há como cruzar). Datas depois da data da base são erros de
 * digitação da fonte e saem do termo (o termo continua valendo).
 */
export async function indexarTermos(
  registros: AsyncIterable<Record<string, string>>,
  dataDaBase: string,
): Promise<TermoIndexado[]> {
  const termos: TermoIndexado[] = [];
  for await (const r of registros) {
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
    termos.push({
      documento,
      numero: serie ? `${numeroBase}-${serie}` : numeroBase,
      ...(data && data <= dataDaBase ? { data } : {}),
      ...(uf ? { uf } : {}),
      ...(municipio ? { municipio } : {}),
    });
  }
  return termos;
}

import type { PontoDeReferencia } from '@produdoc/dominio';

/**
 * Porta de saída: o ponto de cada município de onde se mede a proximidade das unidades de
 * atendimento (#55), por exemplo a sede municipal.
 * Garante: devolve o ponto com a descrição do que ele é ("sede municipal de X") e a fonte, ou
 * `undefined` quando não tem referência conferida para o município (aí a proximidade não é calculada).
 * Recebe o nome oficial do município. Não usa rede nem localização da família.
 */
export interface ReferenciaDeMunicipios {
  pontoDe(uf: string, municipio: string): Promise<PontoDeReferencia | undefined>;
}

/** Sem referência: nenhuma distância é calculada. */
export const SEM_REFERENCIA_DE_MUNICIPIOS: ReferenciaDeMunicipios = {
  pontoDe: async () => undefined,
};

import type { ReferenciaDeMunicipios } from '@produdoc/aplicacao';
import type { PontoDeReferencia } from '@produdoc/dominio';
import { SEDES_MUNICIPAIS_DE_MT } from './sedes-municipais-mt';

/** A mesma fonte da tabela `SEDES_MUNICIPAIS_DE_MT` (coordenadas das sedes do IBGE). */
export const FONTE_DAS_SEDES =
  'https://github.com/kelvins/municipios-brasileiros/blob/main/csv/municipios.csv';

const SEDES = new Map(
  SEDES_MUNICIPAIS_DE_MT.map(([m, latitude, longitude]) => [m, { latitude, longitude }]),
);

/**
 * Ponto de referência de cada município de MT para medir a proximidade das unidades de atendimento
 * (#55): a **sede municipal** (área urbana principal), sem rede. Fora de MT, ou com nome que não é o
 * oficial, não há referência e a proximidade não é calculada. A distância medida daqui é em linha
 * reta até a sede, não até a casa da família nem por estrada.
 */
export class ReferenciaPorSedeMunicipal implements ReferenciaDeMunicipios {
  async pontoDe(uf: string, municipio: string): Promise<PontoDeReferencia | undefined> {
    const sede = uf.trim().toUpperCase() === 'MT' ? SEDES.get(municipio) : undefined;
    return sede
      ? { ...sede, descricao: `sede municipal de ${municipio}`, fonte: FONTE_DAS_SEDES }
      : undefined;
  }
}

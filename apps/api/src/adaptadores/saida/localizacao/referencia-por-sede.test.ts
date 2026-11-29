import { describe, expect, it } from 'vitest';
import { FONTE_DAS_SEDES, ReferenciaPorSedeMunicipal } from './referencia-por-sede';

const referencia = new ReferenciaPorSedeMunicipal();

describe('ReferenciaPorSedeMunicipal', () => {
  it('devolve a sede municipal com descrição e fonte', async () => {
    expect(await referencia.pontoDe('mt', 'Poconé')).toEqual({
      latitude: -16.266,
      longitude: -56.6261,
      descricao: 'sede municipal de Poconé',
      fonte: FONTE_DAS_SEDES,
    });
  });

  it('fora de MT ou sem o nome oficial, não há referência', async () => {
    expect(await referencia.pontoDe('GO', 'Poconé')).toBeUndefined();
    expect(await referencia.pontoDe('MT', 'Pocone do Sul')).toBeUndefined();
  });
});

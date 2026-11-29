import { MUNICIPIOS_DE_MT } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { distanciaKm, LocalizadorPorSedeMunicipal } from './localizador-por-sede';
import { SEDES_MUNICIPAIS_DE_MT } from './sedes-municipais-mt';

const localizador = new LocalizadorPorSedeMunicipal();

describe('LocalizadorPorSedeMunicipal', () => {
  it('a tabela tem as 142 sedes, com o nome oficial de cada município', () => {
    expect(SEDES_MUNICIPAIS_DE_MT.map(([m]) => m).sort()).toEqual([...MUNICIPIOS_DE_MT].sort());
  });

  it('cada sede aponta para o próprio município', async () => {
    for (const [municipio, lat, lon] of SEDES_MUNICIPAIS_DE_MT) {
      expect(await localizador.municipioEm(lat, lon)).toBe(municipio);
    }
  });

  it('perto da cidade, escolhe a sede mais próxima', async () => {
    // Uns 5 km a leste do centro de Poconé.
    expect(await localizador.municipioEm(-16.26, -56.58)).toBe('Poconé');
  });

  it('fora de MT ou longe demais de qualquer sede, não decide', async () => {
    expect(await localizador.municipioEm(-23.55, -46.63)).toBeUndefined(); // São Paulo
    expect(await localizador.municipioEm(-7.35, -50.15)).toBeUndefined(); // borda do retângulo, no Pará
    expect(await localizador.municipioEm(Number.NaN, -56)).toBeUndefined();
  });

  it('distância em linha reta', () => {
    expect(distanciaKm(-15.6, -56.1, -15.6, -56.1)).toBe(0);
    expect(distanciaKm(0, 0, 0, 1)).toBeCloseTo(111.19, 1);
  });
});

import type { LocalizadorDeMunicipio } from '@produdoc/aplicacao';
import { SEDES_MUNICIPAIS_DE_MT } from './sedes-municipais-mt';

/** Retângulo que contém Mato Grosso, com folga: fora dele a coordenada não é de MT. */
const LIMITES_DE_MT = { latMin: -18.1, latMax: -7.3, lonMin: -61.7, lonMax: -50.1 };
/** Mais longe que isso da sede mais próxima, não se arrisca um município. */
export const DISTANCIA_MAXIMA_KM = 150;

const RAIO_DA_TERRA_KM = 6371;
const rad = (graus: number) => (graus * Math.PI) / 180;

/** Distância em linha reta (haversine), em km. */
export function distanciaKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * RAIO_DA_TERRA_KM * Math.asin(Math.sqrt(a));
}

/**
 * Município pela **sede municipal mais próxima** (#27), sem rede e sem guardar nada. É aproximado:
 * perto da divisa entre dois municípios, ou numa propriedade longe da cidade em município grande, pode
 * apontar o vizinho. Fora do retângulo de MT ou a mais de `DISTANCIA_MAXIMA_KM` da sede mais próxima,
 * não decide. O município entra na ficha como dito pelo agricultor (não conferido) e a linha do tempo
 * diz "aproximado". Trocar por um adaptador com os limites oficiais do IBGE não muda a porta.
 */
export class LocalizadorPorSedeMunicipal implements LocalizadorDeMunicipio {
  async municipioEm(latitude: number, longitude: number): Promise<string | undefined> {
    const { latMin, latMax, lonMin, lonMax } = LIMITES_DE_MT;
    if (!(latitude >= latMin && latitude <= latMax && longitude >= lonMin && longitude <= lonMax)) {
      return undefined;
    }
    let melhor: { municipio: string; km: number } | undefined;
    for (const [municipio, lat, lon] of SEDES_MUNICIPAIS_DE_MT) {
      const km = distanciaKm(latitude, longitude, lat, lon);
      if (!melhor || km < melhor.km) melhor = { municipio, km };
    }
    return melhor && melhor.km <= DISTANCIA_MAXIMA_KM ? melhor.municipio : undefined;
  }
}

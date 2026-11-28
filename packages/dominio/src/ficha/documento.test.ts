import { describe, expect, it } from 'vitest';
import { CAMADA_DO_DOCUMENTO, TIPOS_DE_DOCUMENTO, ehTipoDeDocumento } from './documento';

describe('documentos do MVP', () => {
  it('reconhece só os tipos conhecidos', () => {
    expect(ehTipoDeDocumento('car')).toBe(true);
    expect(ehTipoDeDocumento('passaporte')).toBe(false);
  });

  it('a ordem dos tipos respeita a ordem das camadas (regra do "um passo por vez")', () => {
    const camadas = TIPOS_DE_DOCUMENTO.map((t) => CAMADA_DO_DOCUMENTO[t]);
    expect(camadas).toEqual([...camadas].sort());
  });
});

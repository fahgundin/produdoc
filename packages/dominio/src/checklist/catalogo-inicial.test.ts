import { describe, expect, it } from 'vitest';
import { catalogoInicialDeMT, ID_DO_MODELO_INICIAL_DE_MT } from './catalogo-inicial';

const agora = new Date('2026-11-28T12:00:00Z');

describe('catálogo inicial de MT (seed)', () => {
  const { requisitos, modelo } = catalogoInicialDeMT(agora);

  it('os 7 documentos fixos de antes viram requisitos do modelo inicial de MT, na ordem das camadas', () => {
    expect(modelo.id).toBe(ID_DO_MODELO_INICIAL_DE_MT);
    expect(modelo.dados.uf).toBe('MT');
    expect(modelo.dados.requisitoIds).toEqual([
      'cpf',
      'identidade',
      'comprovante-residencia',
      'caf',
      'comprovante-terra',
      'car',
      'consulta-embargo',
    ]);
    const camadas = requisitos.map((r) => r.dados.camada);
    expect(camadas).toEqual([...camadas].sort());
  });

  it('todo requisito do seed tem link de referência, está ativo e vale para toda ficha', () => {
    for (const r of requisitos) {
      expect(r.dados.linkDeReferencia).toMatch(/^https?:\/\//);
      expect(r.ativo).toBe(true);
      expect(r.dados.regras).toEqual([]);
    }
  });
});

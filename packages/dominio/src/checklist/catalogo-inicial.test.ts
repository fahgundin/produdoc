import { describe, expect, it } from 'vitest';
import {
  catalogoInicialDeMT,
  ID_DO_MODELO_INICIAL_DE_MT,
  REVISOR_DO_SEED,
} from './catalogo-inicial';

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

describe('revisão do catálogo inicial de MT (#134)', () => {
  const { requisitos } = catalogoInicialDeMT(agora);

  it('o CAF indica a Empaer em Mato Grosso e cita a página dela', () => {
    const caf = requisitos.find((r) => r.id === 'caf');
    expect(caf?.dados.orgaoEmissor).toContain('Empaer');
    expect(caf?.dados.linkDeReferencia).toBe(
      'https://www.empaer.mt.gov.br/caf-cadastro-da-agricultura-familiar',
    );
  });

  it('registra quem revisou, mas continua reconhecido como revisão do seed', () => {
    for (const r of requisitos) {
      expect(r.revisadoPor).toBe('seed-inicial: Guilherme Magalhães');
      expect(r.revisadoPor.startsWith(REVISOR_DO_SEED)).toBe(true);
    }
  });
});

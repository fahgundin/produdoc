// @vitest-environment jsdom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AtendimentoSemCar } from './AtendimentoSemCar';

const base = {
  etapa: 'concluido' as const,
  iniciadoEm: '2026-11-29T12:00:00.000Z',
  semCarRelatado: true,
  pendencias: ['mapa' as const],
};

describe('atendimento sem CAR no painel', () => {
  it('mostra o relato e as pendências sem chamar de conferido', () => {
    render(
      <AtendimentoSemCar
        atendimento={{
          ...base,
          imovel: 'Sítio Exemplo',
          documentoDaTerra: 'tem',
          nomeDoDocumento: 'declaração',
        }}
      />,
    );
    expect(screen.getByText('Sítio Exemplo')).toBeDefined();
    expect(screen.getByText('disse que tem (declaração)')).toBeDefined();
    expect(screen.getByText(/CAR continua pendente/)).toBeDefined();
    expect(screen.getByText(/identificação da área/)).toBeDefined();
  });

  it.each([
    [{ encerramento: 'cadastro-existente' as const }, /já existir um cadastro/],
    [{ encerramento: 'outra-uf' as const }, /fora de Mato Grosso/],
    [{ etapa: 'mapa' as const, pausado: true }, /pausado/],
    [{ etapa: 'mapa' as const }, /em andamento/],
  ])('situação %o', (extra, texto) => {
    render(<AtendimentoSemCar atendimento={{ ...base, ...extra }} />);
    expect(screen.getByText(texto)).toBeDefined();
  });
});

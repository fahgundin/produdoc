// @vitest-environment jsdom
import type { FichaResumoDto } from '@produdoc/contratos';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FilaDeFichas } from './FilaDeFichas';

const ficha: FichaResumoDto = {
  id: 'f',
  nomeResponsavel: 'Maria Souza',
  municipio: '',
  uf: 'MT',
  origem: 'whatsapp',
  progresso: 0,
  proximoPasso: null,
  etapa: 'em-coleta',
  aguardandoResposta: false,
  instituicaoId: null,
  intermediarioId: null,
  atualizadaEm: '2026-11-28T12:00:00.000Z',
};

const mostrar = (extra: Partial<FichaResumoDto>) =>
  render(<FilaDeFichas fichas={[{ ...ficha, ...extra }]} aoSelecionar={() => {}} />);

afterEach(cleanup);

describe('FilaDeFichas: possível lead (#125)', () => {
  it('enquanto interpreta, mostra o selo', () => {
    mostrar({ possivelLead: true, interpretandoHistoria: true });
    expect(screen.getByText(/Interpretando a história/)).toBeTruthy();
    expect(screen.queryByText(/Possível lead/)).toBeNull();
  });

  it('terminada a leitura, fica como possível lead', () => {
    mostrar({ possivelLead: true, interpretandoHistoria: false });
    expect(screen.getByText(/Possível lead/)).toBeTruthy();
    expect(screen.queryByText(/Interpretando/)).toBeNull();
  });

  it('sem história, nenhum selo', () => {
    mostrar({});
    expect(screen.queryByText(/Interpretando|Possível lead/)).toBeNull();
  });
});

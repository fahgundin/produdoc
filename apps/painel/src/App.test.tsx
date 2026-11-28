// @vitest-environment jsdom
import type { FichaDetalheDto, FichaResumoDto } from '@produdoc/contratos';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { ClienteApi } from './servicos/cliente-api';

const doc = (
  tipo: FichaDetalheDto['documentos'][number]['tipo'],
  situacao: FichaDetalheDto['documentos'][number]['situacao'] = 'pendente',
) => ({
  tipo,
  camada: 1,
  situacao,
  atualizadoEm: '2026-11-28T12:00:00.000Z',
});

const resumo: FichaResumoDto = {
  id: 'f1',
  nomeResponsavel: 'Ana Teste',
  municipio: 'Poconé',
  uf: 'MT',
  origem: 'whatsapp',
  progresso: 0,
  proximoPasso: { ...doc('car', 'irregular'), observacao: 'CAR suspenso' },
  etapa: 'novo-lead',
  instituicaoId: null,
  intermediarioId: null,
  atualizadaEm: '2026-11-28T12:00:00.000Z',
};

const detalhe: FichaDetalheDto = {
  ...resumo,
  telefone: '5565999990001',
  cpfMascarado: null,
  documentos: [doc('cpf'), doc('car', 'irregular')],
  dadosCadastrais: {},
  eventos: [],
  criadaEm: '2026-11-28T12:00:00.000Z',
};

const apiFalsa = (): ClienteApi => ({
  listarFichas: vi.fn().mockResolvedValue([resumo]),
  buscarFicha: vi.fn().mockResolvedValue(detalhe),
  atualizarDocumento: vi.fn().mockResolvedValue(detalhe),
});

afterEach(cleanup);

describe('Painel', () => {
  it('mostra a fila com o próximo passo de cada família', async () => {
    render(<App api={apiFalsa()} />);
    expect(await screen.findByText('Ana Teste')).toBeTruthy();
    expect(screen.getByText('CAR (Irregular)')).toBeTruthy();
  });

  it('abre a ficha e atualiza um documento', async () => {
    const api = apiFalsa();
    render(<App api={api} />);
    fireEvent.click(await screen.findByText('Ana Teste'));
    const seletor = await screen.findByLabelText('Situação de CPF');
    fireEvent.change(seletor, { target: { value: 'conferido' } });
    expect(api.atualizarDocumento).toHaveBeenCalledWith('f1', 'cpf', 'conferido', undefined);
  });
});

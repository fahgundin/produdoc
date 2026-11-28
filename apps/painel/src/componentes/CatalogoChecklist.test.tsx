// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { RequisitoDto } from '@produdoc/contratos';
import { CatalogoChecklist } from './CatalogoChecklist';
import { catalogoFalso } from '../servicos/catalogo-falso';
import { ErroDaApi } from '../servicos/cliente-api';

const requisito: RequisitoDto = {
  id: 'car',
  nome: 'CAR',
  nomeSimples: 'o CAR',
  descricao: '',
  camada: 4,
  orgaoEmissor: null,
  validadeEmDias: null,
  linkDeReferencia: 'https://example.org/car',
  regras: [],
  situacao: 'ativo',
  criadoEm: '2024-01-01T12:00:00Z',
  revisadoEm: '2024-01-01T12:00:00Z',
  revisadoPor: 'gestora',
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('prevê o impacto das regras e apresenta erro junto ao campo', async () => {
  vi.setSystemTime(new Date('2026-11-28T12:00:00Z'));
  const api = catalogoFalso();
  vi.mocked(api.listarRequisitos).mockResolvedValue([requisito]);
  vi.mocked(api.preverAplicabilidade).mockResolvedValue({
    passamAAtender: [],
    deixamDeAtender: [{ id: 'f1', nomeResponsavel: 'Família Exemplo' }],
  });
  vi.mocked(api.salvarRequisito).mockRejectedValue(
    new ErroDaApi('LINK_DE_REFERENCIA_INVALIDO', 'Referência inválida'),
  );
  render(<CatalogoChecklist api={api} podeEditar aoFalhar={vi.fn()} />);
  expect(await screen.findByText('Revisão em atraso')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Editar CAR' }));
  fireEvent.click(screen.getByRole('button', { name: 'Acrescentar regra' }));
  fireEvent.change(screen.getByLabelText('Municípios'), { target: { value: 'Cuiabá' } });
  fireEvent.click(screen.getByRole('button', { name: 'Prévia de aplicabilidade' }));
  expect(await screen.findByText('Família Exemplo')).toBeTruthy();
  expect(api.preverAplicabilidade).toHaveBeenCalledWith({
    regras: [{ municipios: ['Cuiabá'] }],
    regrasAnteriores: [],
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar requisito' }));
  expect(await screen.findByText('Referência inválida')).toBeTruthy();
  expect(screen.getByLabelText('Link de referência').getAttribute('aria-invalid')).toBe('true');
});

it('monta um modelo selecionando os requisitos ativos', async () => {
  const api = catalogoFalso();
  vi.mocked(api.listarRequisitos).mockResolvedValue([requisito]);
  vi.mocked(api.salvarModelo).mockResolvedValue({
    id: 'mt',
    nome: 'Modelo MT',
    descricao: '',
    uf: 'MT',
    linhaDeCredito: null,
    requisitoIds: ['car'],
    situacao: 'ativo',
    criadoEm: requisito.criadoEm,
    revisadoEm: requisito.revisadoEm,
    revisadoPor: 'gestora',
  });
  render(<CatalogoChecklist api={api} podeEditar aoFalhar={vi.fn()} />);
  await screen.findByText('CAR');
  fireEvent.click(screen.getByRole('button', { name: 'Novo modelo' }));
  const formulario = screen.getByRole('form', { name: 'Modelo de checklist' });
  fireEvent.change(within(formulario).getByLabelText('Nome'), { target: { value: 'Modelo MT' } });
  fireEvent.click(within(formulario).getByRole('checkbox', { name: 'CAR' }));
  fireEvent.click(within(formulario).getByRole('button', { name: 'Salvar modelo' }));
  expect(await screen.findByRole('button', { name: 'Editar Modelo MT' })).toBeTruthy();
  expect(api.salvarModelo).toHaveBeenCalledWith(undefined, {
    nome: 'Modelo MT',
    descricao: '',
    uf: 'MT',
    requisitoIds: ['car'],
  });
});

it('permite criar e inativar um requisito pela tela', async () => {
  const api = catalogoFalso();
  vi.mocked(api.salvarRequisito).mockResolvedValue(requisito);
  vi.mocked(api.situacaoDoRequisito).mockResolvedValue({ ...requisito, situacao: 'inativo' });
  render(<CatalogoChecklist api={api} podeEditar aoFalhar={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Novo requisito' }));
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'CAR' } });
  fireEvent.change(screen.getByLabelText('Nome para o agricultor'), { target: { value: 'o CAR' } });
  fireEvent.change(screen.getByLabelText('Link de referência'), {
    target: { value: requisito.linkDeReferencia },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar requisito' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Inativar CAR' }));
  expect(await screen.findByRole('button', { name: 'Reativar CAR' })).toBeTruthy();
  expect(api.situacaoDoRequisito).toHaveBeenCalledWith('car', 'inativo');
});

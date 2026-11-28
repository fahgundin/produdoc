// @vitest-environment jsdom
import type { FichaDetalheDto, FichaResumoDto } from '@produdoc/contratos';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { ErroDaApi, type ClienteApi } from './servicos/cliente-api';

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

const usuario = {
  id: 'tecnico-exemplo',
  nome: 'Técnica (demo)',
  email: 'tecnica@cooperativa-exemplo.org',
  instituicaoId: 'cooperativa-exemplo',
  papel: 'intermediario' as const,
};

const apiFalsa = (logado = true): ClienteApi => ({
  entrar: vi.fn().mockResolvedValue(usuario),
  usuarioAtual: vi.fn().mockResolvedValue(logado ? usuario : null),
  sair: vi.fn(),
  listarFichas: vi.fn().mockResolvedValue([resumo]),
  buscarFicha: vi.fn().mockResolvedValue(detalhe),
  criarFicha: vi.fn(),
  enviarBoasVindas: vi.fn(),
  atualizarDocumento: vi.fn().mockResolvedValue(detalhe),
});

afterEach(cleanup);

describe('Login', () => {
  it('sem sessão mostra a tela de entrada; ao entrar, mostra a fila', async () => {
    const api = apiFalsa(false);
    render(<App api={api} loginsDeDemonstracao={['tecnica@cooperativa-exemplo.org']} />);
    fireEvent.click(await screen.findByText('tecnica@cooperativa-exemplo.org'));
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'demo-produdoc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Ana Teste')).toBeTruthy();
    expect(api.entrar).toHaveBeenCalledWith('tecnica@cooperativa-exemplo.org', 'demo-produdoc');
  });

  it('login recusado mostra a mensagem da API', async () => {
    const api = apiFalsa(false);
    vi.mocked(api.entrar).mockRejectedValue(
      new ErroDaApi('CREDENCIAIS_INVALIDAS', 'E-mail ou senha incorretos'),
    );
    render(<App api={api} />);
    fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: 'x@y.org' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('E-mail ou senha incorretos');
  });

  it('sessão vencida no meio do uso volta para a tela de entrada', async () => {
    const api = apiFalsa();
    vi.mocked(api.buscarFicha).mockRejectedValue(
      new ErroDaApi('SESSAO_INVALIDA', 'Entre novamente'),
    );
    render(<App api={api} />);
    fireEvent.click(await screen.findByText('Ana Teste'));
    expect((await screen.findByRole('status')).textContent).toContain('sessão terminou');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('link ?ficha= abre a ficha depois de entrar', async () => {
    const api = apiFalsa();
    render(<App api={api} fichaInicial="f1" />);
    expect(await screen.findByLabelText('Situação de CPF')).toBeTruthy();
    expect(api.buscarFicha).toHaveBeenCalledWith('f1');
  });

  it('sair limpa a sessão', async () => {
    const api = apiFalsa();
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sair' }));
    expect(api.sair).toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeTruthy();
  });
});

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

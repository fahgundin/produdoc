// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import type { ClienteDebug } from './cliente-debug';

const estado = {
  adaptadores: [
    { porta: 'mensageiro (WhatsApp)', adaptador: 'desenvolvimento', estado: 'simulado' as const },
    {
      porta: 'persistência',
      adaptador: 'PostgreSQL',
      estado: 'erro' as const,
      ultimaVerificacao: { em: '2026-11-28T12:00:00.000Z', ok: false, detalhe: 'ECONNREFUSED' },
    },
  ],
  simulacoes: { falhaNoEnvio: false, transcricaoIndisponivel: false },
  painelUrl: 'http://localhost:5173',
};

const resultado = {
  execucoes: [
    {
      correlacao: 'c-1',
      descricao: 'mensagem de texto simulada',
      inicio: '2026-11-28T12:00:00.000Z',
      duracaoMs: 3,
      ok: true,
      etapas: [{ nome: 'mensageiro.enviarTexto', duracaoMs: 1, ok: true }],
      acao: 'proximo-passo-enviado',
    },
  ],
  conversa: {
    telefone: '5565999990001',
    mensagens: [
      {
        direcao: 'recebida' as const,
        texto: 'oi',
        em: '2026-11-28T12:00:00.000Z',
        correlacao: 'c-1',
      },
      {
        direcao: 'enviada' as const,
        texto: 'Maria, o próximo passo é o CAR.',
        em: '2026-11-28T12:00:00.000Z',
        correlacao: 'c-1',
      },
    ],
    ficha: null,
  },
};

const apiFalsa = (): ClienteDebug => ({
  estado: vi.fn().mockResolvedValue(estado),
  verificarAdaptadores: vi.fn().mockResolvedValue(estado),
  simular: vi.fn().mockResolvedValue({
    ...estado,
    simulacoes: { falhaNoEnvio: true, transcricaoIndisponivel: false },
  }),
  familias: vi.fn().mockResolvedValue([
    {
      fichaId: 'demo-1',
      nomeResponsavel: 'Maria Exemplo',
      telefone: '5565999990001',
      municipio: 'Poconé',
      etapa: 'em-conferencia',
    },
  ]),
  enviar: vi.fn().mockResolvedValue(resultado),
  conversa: vi.fn().mockResolvedValue({ ...resultado.conversa, mensagens: [] }),
  execucoes: vi.fn().mockResolvedValue(resultado.execucoes),
  cenario: vi.fn().mockResolvedValue(resultado),
});

afterEach(cleanup);

describe('painel de debug', () => {
  it('mostra o estado de cada adaptador, inclusive erro na última verificação', async () => {
    render(<App api={apiFalsa()} />);
    expect(await screen.findByText(/ECONNREFUSED/)).toBeTruthy();
    expect(screen.getByText('simulado')).toBeTruthy();
    expect(screen.getByText(/só desenvolvimento/i)).toBeTruthy();
  });

  it('envia mensagem da família escolhida e mostra a resposta e a execução', async () => {
    const api = apiFalsa();
    render(<App api={api} />);
    // Espera as famílias carregarem: sem a opção, o `change` não escolheria o produtor.
    await screen.findByRole('option', { name: /Maria Exemplo/ });
    fireEvent.change(screen.getByLabelText('Produtor'), {
      target: { value: '5565999990001' },
    });
    fireEvent.change(screen.getByLabelText('Mensagem do produtor'), { target: { value: 'oi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    const mensagens = await screen.findByRole('list', { name: 'Mensagens' });
    expect(await within(mensagens).findByText('Maria, o próximo passo é o CAR.')).toBeTruthy();
    expect(api.enviar).toHaveBeenCalledWith({
      telefone: '5565999990001',
      texto: 'oi',
      tipo: 'texto',
    });
    expect(screen.getAllByText(/proximo-passo-enviado/).length).toBeGreaterThan(0);
  });

  it('roda um cenário e liga a simulação de falha', async () => {
    const api = apiFalsa();
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Pedido de ajuda' }));
    expect(api.cenario).toHaveBeenCalledWith('pedido-de-ajuda');
    fireEvent.click(screen.getByLabelText(/Falha no envio/));
    expect(api.simular).toHaveBeenCalledWith({ falhaNoEnvio: true });
  });

  it('API sem debug ligado mostra como ligar', async () => {
    const api = apiFalsa();
    vi.mocked(api.estado).mockRejectedValue(
      new Error('Debug desligado na API: suba com DEBUG_PAINEL=sim'),
    );
    render(<App api={api} />);
    expect((await screen.findByRole('alert')).textContent).toContain('DEBUG_PAINEL=sim');
  });
});

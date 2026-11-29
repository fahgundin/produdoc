// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { ErroDaApi, type ArquivoDaFicha } from '../servicos/cliente-api';
import { clienteFalso } from '../servicos/cliente-falso';
import { ExportarFicha } from './ExportarFicha';

const arquivo: ArquivoDaFicha = {
  conteudo: new Blob(['conteudo ficticio']),
  nomeDoArquivo: 'ficha-cadastral-f1-2026-11-28.pdf',
};
const salvos: string[] = [];
const revogados: string[] = [];

beforeEach(() => {
  salvos.length = 0;
  revogados.length = 0;
  URL.createObjectURL = vi.fn(() => 'blob:ficha');
  URL.revokeObjectURL = vi.fn((url: string) => void revogados.push(url));
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    salvos.push(`${this.download} ${this.href}`);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const botao = (nome: string) => screen.getByRole<HTMLButtonElement>('button', { name: nome });

describe('exportar a ficha', () => {
  it.each([
    ['Baixar PDF', 'pdf'],
    ['Baixar CSV', 'csv'],
  ])('%s pede o formato, avisa que está preparando e salva o arquivo', async (nome, formato) => {
    let entregar: (a: ArquivoDaFicha) => void = () => {};
    const exportar = vi.fn(() => new Promise<ArquivoDaFicha>((r) => (entregar = r)));
    render(<ExportarFicha exportar={exportar} aoFalhar={vi.fn()} />);

    fireEvent.click(botao(nome));
    expect(exportar).toHaveBeenCalledWith(formato);
    expect(screen.getByText(`Preparando o ${formato.toUpperCase()}…`)).toBeTruthy();
    expect(botao('Baixar PDF').disabled).toBe(true);
    expect(botao('Baixar CSV').disabled).toBe(true);

    entregar(arquivo);
    await waitFor(() => expect(botao(nome).disabled).toBe(false));
    expect(salvos).toEqual(['ficha-cadastral-f1-2026-11-28.pdf blob:ficha']);
    await waitFor(() => expect(revogados).toEqual(['blob:ficha']));
    expect(screen.queryByText(/Preparando/)).toBeNull();
  });

  it('mostra o erro como alerta e deixa tentar de novo', async () => {
    const exportar = vi
      .fn()
      .mockRejectedValueOnce(new ErroDaApi('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada'))
      .mockResolvedValue(arquivo);
    const aoFalhar = vi.fn();
    render(<ExportarFicha exportar={exportar} aoFalhar={aoFalhar} />);

    fireEvent.click(botao('Baixar PDF'));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Não foi possível baixar o PDF: Ficha não encontrada',
    );
    expect(salvos).toEqual([]);
    expect(aoFalhar).not.toHaveBeenCalled();

    fireEvent.click(botao('Baixar PDF'));
    await waitFor(() => expect(salvos).toHaveLength(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sessão vencida vai para o tratamento do painel', async () => {
    const erro = new ErroDaApi('SESSAO_INVALIDA', 'Entre novamente');
    const aoFalhar = vi.fn();
    render(<ExportarFicha exportar={vi.fn().mockRejectedValue(erro)} aoFalhar={aoFalhar} />);
    fireEvent.click(botao('Baixar CSV'));
    await waitFor(() => expect(aoFalhar).toHaveBeenCalledWith(erro));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('não salva o arquivo se a pessoa saiu da ficha antes de ele chegar', async () => {
    let entregar: (a: ArquivoDaFicha) => void = () => {};
    const pronto = new Promise<ArquivoDaFicha>((r) => (entregar = r));
    const { unmount } = render(<ExportarFicha exportar={() => pronto} aoFalhar={vi.fn()} />);
    fireEvent.click(botao('Baixar PDF'));
    unmount();
    entregar(arquivo);
    await pronto;
    expect(salvos).toEqual([]);
  });

  it('na ficha aberta, baixa a ficha certa pela API', async () => {
    const api = clienteFalso();
    vi.mocked(api.usuarioAtual).mockResolvedValue({
      id: 'tecnica',
      nome: 'Técnica (demo)',
      email: 'tecnica@cooperativa-exemplo.org',
      instituicaoId: 'cooperativa-exemplo',
      papel: 'intermediario',
    });
    vi.mocked(api.exportarFicha).mockResolvedValue(arquivo);
    render(<App api={api} fichaInicial="l1" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Baixar PDF' }));
    await waitFor(() => expect(salvos).toHaveLength(1));
    expect(api.exportarFicha).toHaveBeenCalledWith('l1', 'pdf');
  });
});

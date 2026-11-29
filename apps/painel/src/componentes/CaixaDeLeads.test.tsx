// @vitest-environment jsdom
import type { FichaDetalheDto, LeadDto, UsuarioDto } from '@produdoc/contratos';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { clienteFalso } from '../servicos/cliente-falso';
import { ErroDaApi, type ClienteApi } from '../servicos/cliente-api';

const tecnica: UsuarioDto = {
  id: 'tecnica',
  nome: 'Técnica (demo)',
  email: 'tecnica@cooperativa-exemplo.org',
  instituicaoId: 'cooperativa-exemplo',
  papel: 'intermediario',
};
const gestora: UsuarioDto = {
  ...tecnica,
  id: 'gestora',
  nome: 'Gestora (demo)',
  papel: 'administrador-da-instituicao',
};
const colegas = [
  { id: 'gestora', nome: 'Gestora (demo)' },
  { id: 'tecnica', nome: 'Técnica (demo)' },
  { id: 'bruno', nome: 'Bruno (demo)' },
];

const lead = (extra: Partial<LeadDto> = {}): LeadDto => ({
  id: 'l1',
  nomeResponsavel: 'Ana Teste',
  municipio: 'Poconé',
  uf: 'MT',
  primeiroContatoEm: '2026-11-20T15:00:00.000Z',
  leadDesde: '2026-11-21T15:00:00.000Z',
  instituicaoId: null,
  intermediarioId: null,
  coletado: {
    cpfInformado: true,
    campos: ['areaHectares', 'tipoDePosse'],
    documentosRecebidos: 2,
    documentosExigidos: 7,
  },
  indicadorDeValidacao: 'precisa-de-atencao',
  pontosDeAtencao: [{ assunto: 'atividades', situacao: 'faltando' }],
  semResponsavelAlemDoPrazo: true,
  ...extra,
});

const ficha: FichaDetalheDto = {
  id: 'l1',
  nomeResponsavel: 'Ana Teste',
  municipio: 'Poconé',
  uf: 'MT',
  origem: 'whatsapp',
  progresso: 0,
  proximoPasso: null,
  etapa: 'em-conferencia',
  aguardandoResposta: false,
  instituicaoId: 'cooperativa-exemplo',
  intermediarioId: 'tecnica',
  atualizadaEm: '2026-11-28T12:00:00.000Z',
  telefone: '5565999990001',
  cpfMascarado: null,
  checklist: { modeloId: null, itens: [], historico: [] },
  dadosCadastrais: {},
  eventos: [],
  criadaEm: '2026-11-20T15:00:00.000Z',
};

/** API falsa com a caixa em memória: assumir e descartar tiram o lead dela, como a API real. */
const apiCom = (leads: LeadDto[], usuario: UsuarioDto = tecnica): ClienteApi => {
  let caixa = [...leads];
  const tirar = (id: string) => {
    caixa = caixa.filter((l) => l.id !== id);
    return ficha;
  };
  return {
    ...clienteFalso(),
    usuarioAtual: vi.fn().mockResolvedValue(usuario),
    listarLeads: vi.fn(async () => ({ diasParaAlerta: 3, itens: [...caixa] })),
    listarColegas: vi.fn().mockResolvedValue(colegas),
    assumirLead: vi.fn(async (id: string) => tirar(id)),
    descartarLead: vi.fn(async (id: string) => tirar(id)),
    atribuirLead: vi.fn(async (id: string, intermediarioId: string) => {
      caixa = caixa.map((l) => (l.id === id ? { ...l, intermediarioId } : l));
      return ficha;
    }),
  };
};

const abrirCaixa = async (api: ClienteApi) => {
  render(<App api={api} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Caixa de leads' }));
  await screen.findByRole('heading', { name: 'Caixa de leads' });
};

const itemDe = async (nome: string) => within(await screen.findByRole('listitem', { name: nome }));

afterEach(cleanup);

describe('Caixa de leads', () => {
  it('mostra primeiro contato, município, resumo do coletado e o relatório do validador', async () => {
    await abrirCaixa(apiCom([lead()]));
    const item = await itemDe('Ana Teste');
    expect(item.getByText(/Poconé\/MT/)).toBeTruthy();
    expect(item.getByText(/Primeiro contato:/).textContent).toContain('20/11/2026');
    expect(item.getByText('CPF informado · 2 de 7 documentos recebidos')).toBeTruthy();
    expect(item.getByText('Dados: Área (ha), Tipo de posse')).toBeTruthy();
    expect(item.getByText('Precisa de atenção')).toBeTruthy();
    expect(item.getByText('Atividades: faltando')).toBeTruthy();
    expect(item.getByText('Sem responsável há mais de 3 dias')).toBeTruthy();
    expect(screen.getByText('1 lead sem responsável há mais de 3 dias.')).toBeTruthy();
  });

  it('lead pronto, sem dados e dentro do prazo', async () => {
    await abrirCaixa(
      apiCom([
        lead({
          indicadorDeValidacao: 'pronto',
          pontosDeAtencao: [],
          semResponsavelAlemDoPrazo: false,
          coletado: {
            cpfInformado: false,
            campos: [],
            documentosRecebidos: 0,
            documentosExigidos: 7,
          },
        }),
      ]),
    );
    const item = await itemDe('Ana Teste');
    expect(item.getByText('Pronto')).toBeTruthy();
    expect(item.getByText('CPF não informado · 0 de 7 documentos recebidos')).toBeTruthy();
    expect(item.getByText('Dados: nenhum ainda')).toBeTruthy();
    expect(item.getByText('Sem responsável')).toBeTruthy();
    expect(screen.queryByText(/há mais de 3 dias/)).toBeNull();
  });

  it('avisa quando não há relatório de validação e quando a caixa está vazia', async () => {
    await abrirCaixa(apiCom([lead({ indicadorDeValidacao: null, pontosDeAtencao: [] })]));
    expect((await itemDe('Ana Teste')).getByText('Sem relatório de validação')).toBeTruthy();
    cleanup();
    await abrirCaixa(apiCom([]));
    expect(await screen.findByText('Nenhum lead novo.')).toBeTruthy();
  });

  it('assumir abre a ficha; voltar mostra a caixa atualizada', async () => {
    const api = apiCom([lead()]);
    await abrirCaixa(api);
    fireEvent.click((await itemDe('Ana Teste')).getByRole('button', { name: 'Assumir' }));
    expect(await screen.findByRole('heading', { name: 'Ana Teste', level: 2 })).toBeTruthy();
    expect(api.assumirLead).toHaveBeenCalledWith('l1');
    fireEvent.click(screen.getByRole('button', { name: '← Voltar para os leads' }));
    expect(await screen.findByText('Nenhum lead novo.')).toBeTruthy();
  });

  it('abre a ficha pelo nome sem assumir', async () => {
    const api = apiCom([lead()]);
    await abrirCaixa(api);
    fireEvent.click((await itemDe('Ana Teste')).getByRole('button', { name: 'Ana Teste' }));
    expect(await screen.findByRole('heading', { name: 'Ana Teste', level: 2 })).toBeTruthy();
    expect(api.buscarFicha).toHaveBeenCalledWith('l1');
    expect(api.assumirLead).not.toHaveBeenCalled();
  });

  it('descartar exige o motivo e tira o lead da caixa', async () => {
    const api = apiCom([lead()]);
    await abrirCaixa(api);
    fireEvent.click((await itemDe('Ana Teste')).getByRole('button', { name: 'Descartar' }));
    const confirmar = screen.getByRole('button', { name: 'Confirmar descarte' });
    expect((confirmar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Motivo do descarte'), {
      target: { value: '  Contato repetido ' },
    });
    fireEvent.click(confirmar);
    expect(await screen.findByText('Nenhum lead novo.')).toBeTruthy();
    expect(api.descartarLead).toHaveBeenCalledWith('l1', 'Contato repetido');
    expect(screen.getByRole('status').textContent).toBe('O lead de Ana Teste foi descartado.');
  });

  it('cancelar o descarte não chama a API', async () => {
    const api = apiCom([lead()]);
    await abrirCaixa(api);
    fireEvent.click((await itemDe('Ana Teste')).getByRole('button', { name: 'Descartar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Motivo do descarte')).toBeNull();
    expect(api.descartarLead).not.toHaveBeenCalled();
  });

  it('quem não é administrador não distribui nem mexe no lead de um colega', async () => {
    await abrirCaixa(apiCom([lead({ intermediarioId: 'bruno' })]));
    const item = await itemDe('Ana Teste');
    expect(await item.findByText('Responsável: Bruno (demo)')).toBeTruthy();
    expect(item.queryByRole('button', { name: 'Assumir' })).toBeNull();
    expect(item.queryByRole('button', { name: 'Descartar' })).toBeNull();
    expect(item.queryByLabelText('Atribuir a')).toBeNull();
  });

  it('a pessoa responsável vê o lead como seu e pode assumir', async () => {
    await abrirCaixa(apiCom([lead({ intermediarioId: 'tecnica' })]));
    const item = await itemDe('Ana Teste');
    expect(item.getByText('Responsável: Você')).toBeTruthy();
    expect(item.getByRole('button', { name: 'Assumir' })).toBeTruthy();
  });

  it('o administrador atribui a um colega e vê o novo responsável', async () => {
    const api = apiCom([lead()], gestora);
    await abrirCaixa(api);
    const item = await itemDe('Ana Teste');
    await item.findByRole('option', { name: 'Bruno (demo)' });
    // Quem está logado usa "Assumir": não aparece na lista de colegas.
    expect(item.queryByRole('option', { name: 'Gestora (demo)' })).toBeNull();
    const atribuir = item.getByRole('button', { name: 'Atribuir' }) as HTMLButtonElement;
    expect(atribuir.disabled).toBe(true);
    fireEvent.change(item.getByLabelText('Atribuir a'), { target: { value: 'bruno' } });
    fireEvent.click(atribuir);
    expect(await screen.findByText('Responsável: Bruno (demo)')).toBeTruthy();
    expect(api.atribuirLead).toHaveBeenCalledWith('l1', 'bruno');
    expect(screen.getByRole('status').textContent).toBe(
      'Ana Teste: atendimento atribuído a Bruno (demo).',
    );
  });

  it('se outra pessoa chegou antes, mostra o erro e recarrega a caixa', async () => {
    const api = apiCom([lead()]);
    await abrirCaixa(api);
    const item = await itemDe('Ana Teste');
    vi.mocked(api.assumirLead).mockRejectedValue(
      new ErroDaApi('LEAD_INDISPONIVEL', 'Este lead já saiu da caixa de leads'),
    );
    vi.mocked(api.listarLeads).mockResolvedValue({ diasParaAlerta: 3, itens: [] });
    fireEvent.click(item.getByRole('button', { name: 'Assumir' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Este lead já saiu da caixa de leads',
    );
    expect(await screen.findByText('Nenhum lead novo.')).toBeTruthy();
  });

  it('não permite um segundo clique enquanto a ação está em andamento', async () => {
    const api = apiCom([lead()]);
    vi.mocked(api.assumirLead).mockReturnValue(new Promise(() => {}));
    await abrirCaixa(api);
    const assumir = (await itemDe('Ana Teste')).getByRole('button', { name: 'Assumir' });
    fireEvent.click(assumir);
    await waitFor(() => expect((assumir as HTMLButtonElement).disabled).toBe(true));
    fireEvent.click(assumir);
    expect(api.assumirLead).toHaveBeenCalledTimes(1);
  });

  it('resposta que chega depois de sair da caixa não abre a ficha', async () => {
    const api = apiCom([lead()]);
    let concluir: (f: FichaDetalheDto) => void = () => {};
    vi.mocked(api.assumirLead).mockReturnValue(
      new Promise<FichaDetalheDto>((resolver) => {
        concluir = resolver;
      }),
    );
    await abrirCaixa(api);
    fireEvent.click((await itemDe('Ana Teste')).getByRole('button', { name: 'Assumir' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fichas das famílias' }));
    concluir(ficha);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('heading', { name: 'Ana Teste', level: 2 })).toBeNull();
  });

  it('ficha pedida na fila não abre por cima da caixa de leads', async () => {
    const api = apiCom([lead()]);
    vi.mocked(api.listarFichas).mockResolvedValue([
      {
        ...ficha,
        id: 'f9',
        nomeResponsavel: 'Família da Fila',
        etapa: 'em-conferencia',
      },
    ]);
    let concluir: (f: FichaDetalheDto) => void = () => {};
    vi.mocked(api.buscarFicha).mockReturnValue(
      new Promise<FichaDetalheDto>((resolver) => {
        concluir = resolver;
      }),
    );
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Família da Fila' }));
    fireEvent.click(screen.getByRole('button', { name: 'Caixa de leads' }));
    concluir({ ...ficha, id: 'f9', nomeResponsavel: 'Família da Fila' });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('heading', { name: 'Família da Fila', level: 2 })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Caixa de leads' })).toBeTruthy();
  });

  it('falha ao carregar oferece tentar de novo', async () => {
    const api = apiCom([lead()]);
    vi.mocked(api.listarLeads).mockRejectedValueOnce(new Error('Sem conexão'));
    await abrirCaixa(api);
    expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('listitem', { name: 'Ana Teste' })).toBeTruthy();
  });

  it('sessão vencida numa ação volta para a tela de entrada', async () => {
    const api = apiCom([lead()]);
    vi.mocked(api.assumirLead).mockRejectedValue(
      new ErroDaApi('SESSAO_INVALIDA', 'Entre novamente'),
    );
    await abrirCaixa(api);
    fireEvent.click((await itemDe('Ana Teste')).getByRole('button', { name: 'Assumir' }));
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeTruthy();
  });
});

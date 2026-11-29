// @vitest-environment jsdom
import type {
  FichaDetalheDto,
  FichaResumoDto,
  ItemDoChecklistDto,
  RequisitoDto,
  UsuarioDto,
} from '@produdoc/contratos';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { clienteFalso } from '../servicos/cliente-falso';
import { ErroDaApi, type ClienteApi } from '../servicos/cliente-api';

const AGORA = '2026-11-28T12:00:00.000Z';
const tecnica: UsuarioDto = {
  id: 'tecnica',
  nome: 'Técnica (demo)',
  email: 'tecnica@cooperativa-exemplo.org',
  instituicaoId: 'cooperativa-exemplo',
  papel: 'intermediario',
};

const item = (extra: Partial<ItemDoChecklistDto> & { id: string }): ItemDoChecklistDto => ({
  requisitoId: extra.id,
  origem: 'modelo',
  nome: extra.id.toUpperCase(),
  nomeSimples: extra.id,
  descricao: '',
  camada: 1,
  orgaoEmissor: null,
  linkDeReferencia: null,
  validadeEmDias: null,
  situacao: 'pendente',
  atualizadoEm: AGORA,
  dispensa: null,
  ...extra,
});

const resumo: FichaResumoDto = {
  id: 'f1',
  nomeResponsavel: 'Ana Teste',
  municipio: 'Poconé',
  uf: 'MT',
  origem: 'painel',
  progresso: 33,
  proximoPasso: null,
  etapa: 'em-conferencia',
  aguardandoResposta: false,
  instituicaoId: 'cooperativa-exemplo',
  intermediarioId: 'tecnica',
  atualizadaEm: AGORA,
};

const detalhe: FichaDetalheDto = {
  ...resumo,
  telefone: '5565999990001',
  cpfMascarado: null,
  checklist: {
    modeloId: 'm1',
    historico: [],
    itens: [
      item({
        id: 'cpf',
        situacao: 'conferido',
        orgaoEmissor: 'Órgão de teste',
        linkDeReferencia: 'https://exemplo.org/cpf',
      }),
      item({ id: 'residencia' }),
      item({
        id: 'car',
        camada: 4,
        situacao: 'irregular',
        observacao: 'CAR suspenso',
        orgaoEmissor: 'Órgão ambiental de teste',
        linkDeReferencia: 'https://exemplo.org/car',
      }),
    ],
    prontidao: {
      pronta: false,
      exigidos: 3,
      conferidos: 1,
      pendentes: 1,
      enviados: 0,
      irregulares: 1,
      camadas: [
        { camada: 1, exigidos: 2, conferidos: 1 },
        { camada: 4, exigidos: 1, conferidos: 0 },
      ],
    },
  },
  dadosCadastrais: {},
  eventos: [],
  criadaEm: AGORA,
};

const requisito = (id: string, nome: string): RequisitoDto => ({
  id,
  nome,
  nomeSimples: nome,
  descricao: '',
  camada: 4,
  orgaoEmissor: null,
  linkDeReferencia: 'https://exemplo.org',
  validadeEmDias: null,
  regras: [],
  situacao: 'ativo',
  criadoEm: AGORA,
  revisadoEm: AGORA,
  revisadoPor: 'gestora',
});

const apiCom = (ficha: FichaDetalheDto = detalhe): ClienteApi => {
  const api = clienteFalso();
  vi.mocked(api.usuarioAtual).mockResolvedValue(tecnica);
  vi.mocked(api.listarFichas).mockResolvedValue([resumo]);
  vi.mocked(api.buscarFicha).mockResolvedValue(ficha);
  vi.mocked(api.catalogo.listarRequisitos).mockResolvedValue([
    requisito('car', 'CAR'),
    { ...requisito('antigo', 'Exigência antiga'), situacao: 'inativo' },
  ]);
  return api;
};

const abrirFicha = async (ficha?: FichaDetalheDto) => {
  render(<App api={apiCom(ficha)} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
  await screen.findByRole('heading', { name: 'Checklist de documentos' });
};

const camada = (nome: string) => within(screen.getByRole('region', { name: nome }));

afterEach(cleanup);

describe('checklist da ficha por camada', () => {
  it('agrupa os itens e mostra quanto de cada camada está conferido', async () => {
    await abrirFicha();
    const pessoais = camada('1. Pessoais');
    expect(pessoais.getByText('1 de 2 conferidos')).toBeTruthy();
    expect(pessoais.getByLabelText('Situação de CPF')).toBeTruthy();
    expect(pessoais.queryByLabelText('Situação de CAR')).toBeNull();
    const ambiental = camada('4. Ambiental');
    expect(ambiental.getByText('0 de 1 conferido')).toBeTruthy();
    expect(ambiental.getByText('CAR suspenso')).toBeTruthy();
    expect(screen.queryByRole('region', { name: '2. Enquadramento' })).toBeNull();
  });

  it('diz onde cada pendência se resolve: órgão emissor e documentação', async () => {
    await abrirFicha();
    const ambiental = camada('4. Ambiental');
    expect(ambiental.getByText('Órgão ambiental de teste')).toBeTruthy();
    const link = ambiental.getByRole('link', { name: 'Documentação de referência de CAR' });
    expect(link.getAttribute('href')).toBe('https://exemplo.org/car');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noreferrer');
  });

  it('sem órgão ou referência cadastrados, avisa em vez de inventar', async () => {
    await abrirFicha();
    const pessoais = camada('1. Pessoais');
    expect(pessoais.getByText('Órgão emissor não informado')).toBeTruthy();
    expect(pessoais.getByText('Sem link de referência')).toBeTruthy();
  });

  it('não vira link o que não for endereço http', async () => {
    await abrirFicha({
      ...detalhe,
      checklist: {
        ...detalhe.checklist,
        itens: [item({ id: 'cpf', linkDeReferencia: 'javascript:alert(1)' })],
      },
    });
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('item dispensado continua na camada, com o motivo', async () => {
    await abrirFicha({
      ...detalhe,
      checklist: {
        ...detalhe.checklist,
        itens: [
          item({ id: 'cpf', dispensa: { motivo: 'Não se aplica', por: 'tecnica', em: AGORA } }),
        ],
        prontidao: undefined,
      },
    });
    expect(camada('1. Pessoais').getByText('Dispensado: Não se aplica')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dispensar CPF' })).toBeNull();
  });
});

describe('prontidão documental', () => {
  const comProntidao = (
    p: Partial<NonNullable<FichaDetalheDto['checklist']['prontidao']>>,
  ): FichaDetalheDto => ({
    ...detalhe,
    checklist: { ...detalhe.checklist, prontidao: { ...detalhe.checklist.prontidao!, ...p } },
  });

  it('resume o que falta', async () => {
    await abrirFicha();
    expect(
      screen.getByText('Faltam 2 de 3 itens: 1 irregular, 1 pendente.', { exact: false }),
    ).toBeTruthy();
  });

  it('singular e itens enviados a conferir', async () => {
    await abrirFicha(comProntidao({ conferidos: 2, pendentes: 0, enviados: 1, irregulares: 0 }));
    expect(
      screen.getByText('Falta 1 de 3 itens: 1 enviado a conferir.', { exact: false }),
    ).toBeTruthy();
  });

  it('documentação completa', async () => {
    await abrirFicha(comProntidao({ pronta: true, conferidos: 3, pendentes: 0, irregulares: 0 }));
    expect(screen.getByText('Documentação completa', { exact: false })).toBeTruthy();
  });

  it('sem item exigido, não diz que está pronta', async () => {
    await abrirFicha(comProntidao({ exigidos: 0, conferidos: 0, pendentes: 0, irregulares: 0 }));
    expect(screen.getByText('Nenhum item exigido neste checklist.')).toBeTruthy();
  });
});

describe('filtro da fila por pendência', () => {
  const escolher = (rotulo: string, valor: string) =>
    fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

  const abrirFila = async (api: ClienteApi) => {
    render(<App api={api} />);
    await screen.findByRole('button', { name: 'Ana Teste' });
    await screen.findByRole('option', { name: 'CAR' });
  };

  it('pede à API as famílias com o documento e a situação escolhidos', async () => {
    const api = apiCom();
    await abrirFila(api);
    expect(screen.getByRole('option', { name: 'Exigência antiga (inativo)' })).toBeTruthy();
    escolher('Filtrar por documento', 'car');
    await waitFor(() => expect(api.listarFichas).toHaveBeenLastCalledWith({ pendencia: 'car' }));
    escolher('Filtrar por situação', 'irregular');
    await waitFor(() =>
      expect(api.listarFichas).toHaveBeenLastCalledWith({
        pendencia: 'car',
        situacaoDaPendencia: 'irregular',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtro' }));
    await waitFor(() => expect(api.listarFichas).toHaveBeenLastCalledWith({}));
    expect(screen.queryByRole('button', { name: 'Limpar filtro' })).toBeNull();
  });

  const documento = () => screen.getByLabelText('Filtrar por documento') as HTMLSelectElement;
  const voltarDaFicha = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
    fireEvent.click(await screen.findByRole('button', { name: /Voltar para a fila/ }));
  };

  it.each([
    ['demora', () => new Promise<RequisitoDto[]>(() => {})],
    ['falha', () => Promise.reject(new Error('Sem conexão'))],
  ])(
    'se o catálogo %s na volta, o seletor segue mostrando o documento filtrado',
    async (_, nova) => {
      const api = apiCom();
      await abrirFila(api);
      escolher('Filtrar por documento', 'car');
      vi.mocked(api.catalogo.listarRequisitos).mockImplementation(nova);
      await voltarDaFicha();
      expect(documento().value).toBe('car');
      expect(documento().selectedOptions[0]?.textContent).toBe('CAR');
    },
  );

  it('documento filtrado que sumiu do catálogo não é mostrado como "Qualquer documento"', async () => {
    const api = apiCom();
    await abrirFila(api);
    escolher('Filtrar por documento', 'car');
    vi.mocked(api.catalogo.listarRequisitos).mockResolvedValue([]);
    await voltarDaFicha();
    await waitFor(() =>
      expect(documento().selectedOptions[0]?.textContent).toBe('Documento selecionado'),
    );
    expect(documento().value).toBe('car');
  });

  it('limpar o filtro leva o foco para o seletor de documento', async () => {
    const api = apiCom();
    await abrirFila(api);
    escolher('Filtrar por documento', 'car');
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtro' }));
    expect(document.activeElement).toBe(documento());
  });

  it('criar uma família limpa o filtro, para ela aparecer na fila', async () => {
    const api = apiCom();
    vi.mocked(api.criarFicha).mockResolvedValue({ ...detalhe, nomeResponsavel: 'Maria Nova' });
    await abrirFila(api);
    escolher('Filtrar por documento', 'car');
    fireEvent.click(screen.getByRole('button', { name: 'Nova família' }));
    const preencher = (rotulo: string | RegExp, valor: string) =>
      fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
    preencher('Nome do responsável', 'Maria Nova');
    preencher(/Celular/, '(65) 99999-0055');
    preencher('Município', 'Cáceres');
    fireEvent.submit(screen.getByLabelText('Nome do responsável').closest('form')!);
    await waitFor(() => expect(api.criarFicha).toHaveBeenCalled());
    await waitFor(() => expect(api.listarFichas).toHaveBeenLastCalledWith({}));
    expect(documento().value).toBe('');
  });

  it('avisa quando nenhuma família tem a pendência', async () => {
    const api = apiCom();
    await abrirFila(api);
    vi.mocked(api.listarFichas).mockResolvedValue([]);
    escolher('Filtrar por documento', 'car');
    expect(await screen.findByText('Nenhuma família com essa pendência.')).toBeTruthy();
  });

  it('o filtro continua valendo depois de abrir uma ficha e voltar', async () => {
    const api = apiCom();
    await abrirFila(api);
    escolher('Filtrar por documento', 'car');
    fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
    fireEvent.click(await screen.findByRole('button', { name: /Voltar para a fila/ }));
    await screen.findByRole('button', { name: 'Ana Teste' });
    expect((screen.getByLabelText('Filtrar por documento') as HTMLSelectElement).value).toBe('car');
    expect(api.listarFichas).toHaveBeenLastCalledWith({ pendencia: 'car' });
  });

  it('resposta de um filtro antigo que chega depois é descartada', async () => {
    const api = apiCom();
    await abrirFila(api);
    let concluirAntiga: (f: FichaResumoDto[]) => void = () => {};
    vi.mocked(api.listarFichas)
      .mockReturnValueOnce(new Promise((r) => (concluirAntiga = r)))
      .mockResolvedValue([{ ...resumo, id: 'f2', nomeResponsavel: 'Família Nova' }]);
    escolher('Filtrar por documento', 'car');
    escolher('Filtrar por situação', 'irregular');
    await screen.findByRole('button', { name: 'Família Nova' });
    concluirAntiga([{ ...resumo, nomeResponsavel: 'Família Antiga' }]);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('button', { name: 'Família Antiga' })).toBeNull();
  });

  it('enquanto carrega o novo filtro, não mostra a lista do anterior', async () => {
    const api = apiCom();
    await abrirFila(api);
    vi.mocked(api.listarFichas).mockReturnValue(new Promise(() => {}));
    escolher('Filtrar por documento', 'car');
    expect(screen.getByText('Carregando a fila…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ana Teste' })).toBeNull();
  });

  it('se a consulta falhar, avisa e permite tentar de novo', async () => {
    const api = apiCom();
    await abrirFila(api);
    vi.mocked(api.listarFichas).mockRejectedValueOnce(new Error('Sem conexão'));
    escolher('Filtrar por documento', 'car');
    expect((await screen.findByRole('alert')).textContent).toBe('Sem conexão');
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('button', { name: 'Ana Teste' })).toBeTruthy();
  });

  it('quem entra depois não vê a fila nem o filtro de quem saiu', async () => {
    const api = apiCom();
    vi.mocked(api.entrar).mockResolvedValue({ ...tecnica, id: 'outra' });
    await abrirFila(api);
    escolher('Filtrar por documento', 'car');
    await screen.findByRole('button', { name: 'Ana Teste' });
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    vi.mocked(api.listarFichas).mockReturnValue(new Promise(() => {}));
    fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: 'x@y.org' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Carregando a fila…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ana Teste' })).toBeNull();
    expect((screen.getByLabelText('Filtrar por documento') as HTMLSelectElement).value).toBe('');
    expect(api.listarFichas).toHaveBeenLastCalledWith({});
  });

  it('sessão vencida ao filtrar volta para a tela de entrada', async () => {
    const api = apiCom();
    await abrirFila(api);
    vi.mocked(api.listarFichas).mockRejectedValue(
      new ErroDaApi('SESSAO_INVALIDA', 'Entre novamente'),
    );
    escolher('Filtrar por documento', 'car');
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeTruthy();
  });
});

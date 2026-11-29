// @vitest-environment jsdom
import type { FichaDetalheDto, FichaResumoDto } from '@produdoc/contratos';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { acoesFalsas } from './servicos/acoes-falsas';
import { impedimentosFalsos } from './servicos/impedimentos-falsos';
import { catalogoFalso } from './servicos/catalogo-falso';
import { ErroDaApi, type ClienteApi } from './servicos/cliente-api';

const doc = (
  id: string,
  situacao: FichaDetalheDto['checklist']['itens'][number]['situacao'] = 'pendente',
  nome = id.toUpperCase(),
) => ({
  id,
  requisitoId: id,
  origem: 'modelo' as const,
  nome,
  nomeSimples: `o ${nome}`,
  descricao: '',
  camada: 1,
  orgaoEmissor: null,
  linkDeReferencia: 'https://exemplo.org/norma',
  validadeEmDias: null,
  situacao,
  atualizadoEm: '2026-11-28T12:00:00.000Z',
  dispensa: null,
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
  aguardandoResposta: false,
  instituicaoId: null,
  intermediarioId: null,
  atualizadaEm: '2026-11-28T12:00:00.000Z',
};

const detalhe: FichaDetalheDto = {
  ...resumo,
  telefone: '5565999990001',
  cpfMascarado: null,
  checklist: { modeloId: 'm1', itens: [doc('cpf'), doc('car', 'irregular')], historico: [] },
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
  catalogo: catalogoFalso(),
  acoes: acoesFalsas(),
  impedimentos: impedimentosFalsos(),
  listarLeads: vi.fn(),
  assumirLead: vi.fn(),
  descartarLead: vi.fn(),
  atribuirLead: vi.fn(),
  listarColegas: vi.fn(),
  entrar: vi.fn().mockResolvedValue(usuario),
  usuarioAtual: vi.fn().mockResolvedValue(logado ? usuario : null),
  sair: vi.fn(),
  listarFichas: vi.fn().mockResolvedValue([resumo]),
  registrarDado: vi.fn(),
  confirmarDado: vi.fn(),
  marcarParaPerguntar: vi.fn(),
  ouvirAudio: vi.fn(),
  exportarFicha: vi.fn(),
  buscarFicha: vi.fn().mockResolvedValue(detalhe),
  criarFicha: vi.fn(),
  enviarBoasVindas: vi.fn(),
  atualizarDocumento: vi.fn().mockResolvedValue(detalhe),
  responderAoAgricultor: vi.fn().mockResolvedValue(detalhe),
  devolverAoBot: vi.fn().mockResolvedValue(detalhe),
});

afterEach(cleanup);

describe('Aviso ao agricultor que não sai', () => {
  it('confirma que o documento foi salvo e informa que o aviso não saiu', async () => {
    const api = apiFalsa();
    vi.mocked(api.atualizarDocumento).mockResolvedValue({ ...detalhe, avisoNaoEnviado: true });
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
    fireEvent.change(await screen.findByLabelText('Situação de CPF'), {
      target: { value: 'conferido' },
    });
    const aviso = await screen.findByRole('status');
    expect(aviso.textContent).toContain('A mudança foi salva');
    expect(aviso.textContent).toContain('não foi enviado');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('Fila sem próximo passo da família', () => {
  it.each([
    [86, 'Aguardando conferência'],
    [100, 'Documentos conferidos'],
  ])('com %i%% conferido mostra "%s"', async (progresso, rotulo) => {
    const api = apiFalsa();
    vi.mocked(api.listarFichas).mockResolvedValue([{ ...resumo, progresso, proximoPasso: null }]);
    render(<App api={api} />);
    expect(await screen.findByText(rotulo)).toBeTruthy();
  });
});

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
  it('acrescenta um requisito avulso e dispensa um item com motivo', async () => {
    const api = apiFalsa();
    const novo = doc('termo', 'pendente', 'Termo de teste');
    const itens = [...detalhe.checklist.itens, novo];
    const ajustada = { ...detalhe, checklist: { ...detalhe.checklist, itens } };
    vi.mocked(api.catalogo.acrescentar).mockResolvedValue(ajustada);
    vi.mocked(api.catalogo.dispensar).mockResolvedValue({
      ...ajustada,
      checklist: {
        ...ajustada.checklist,
        itens: itens.map((item) =>
          item.id === 'cpf'
            ? {
                ...item,
                dispensa: {
                  motivo: 'Justificativa de teste',
                  por: usuario.id,
                  em: resumo.atualizadaEm,
                },
              }
            : item,
        ),
      },
    });
    render(<App api={api} fichaInicial="f1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Acrescentar requisito' }));
    const formulario = screen.getByRole('form', { name: 'Acrescentar requisito' });
    fireEvent.click(
      within(formulario).getByRole('checkbox', { name: 'Criar requisito avulso nesta ficha' }),
    );
    fireEvent.change(within(formulario).getByLabelText('Nome'), {
      target: { value: 'Termo de teste' },
    });
    fireEvent.change(within(formulario).getByLabelText('Nome para o agricultor'), {
      target: { value: 'o termo' },
    });
    fireEvent.click(within(formulario).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Termo de teste')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar CPF' }));
    const dispensa = screen.getByRole('form', { name: 'Dispensar item' });
    fireEvent.change(within(dispensa).getByLabelText('Motivo da dispensa'), {
      target: { value: 'Justificativa de teste' },
    });
    fireEvent.click(within(dispensa).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Dispensado: Justificativa de teste')).toBeTruthy();
    expect(api.catalogo.dispensar).toHaveBeenCalledWith('f1', 'cpf', 'Justificativa de teste');
  });

  it('exige ver a prévia do modelo antes de aplicar e mostra os itens novos', async () => {
    const api = apiFalsa();
    const novo = { ...detalhe.checklist.itens[0]!, id: 'cadastro-novo', nome: 'Cadastro novo' };
    const alterada = {
      ...detalhe,
      checklist: { ...detalhe.checklist, itens: [...detalhe.checklist.itens, novo] },
    };
    vi.mocked(api.catalogo.montar).mockResolvedValue(alterada);
    render(<App api={api} fichaInicial="f1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Reaplicar modelo' }));
    expect(api.catalogo.montar).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Gerar prévia' }));
    expect(await screen.findByText('Cadastro novo')).toBeTruthy();
    expect(api.catalogo.montar).toHaveBeenNthCalledWith(1, 'f1', { simular: true });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar reaplicação' }));
    await waitFor(() =>
      expect(api.catalogo.montar).toHaveBeenNthCalledWith(2, 'f1', {
        itensPrevistos: ['cadastro-novo'],
        modeloPrevisto: detalhe.checklist.modeloId,
      }),
    );
  });

  it('mostra o trecho e permite marcar, corrigir e confirmar um dado cadastral', async () => {
    const api = apiFalsa();
    const area = {
      valor: 10,
      origem: 'audio' as const,
      confirmacao: 'rascunho' as const,
      registradoEm: resumo.atualizadaEm,
      precisaRevisao: true,
      historico: [],
      evidenciaDeAudio: { transcricao: 'Tenho dez hectares', audioDisponivel: true },
    };
    const ficha = { ...detalhe, dadosCadastrais: { areaHectares: area } };
    vi.mocked(api.buscarFicha).mockResolvedValue(ficha);
    vi.mocked(api.marcarParaPerguntar).mockResolvedValue({
      ...ficha,
      dadosCadastrais: { areaHectares: { ...area, perguntarNovamente: true } },
    });
    vi.mocked(api.confirmarDado).mockResolvedValue({
      ...ficha,
      dadosCadastrais: { areaHectares: { ...area, confirmacao: 'confirmado-pelo-intermediario' } },
    });
    vi.mocked(api.registrarDado).mockResolvedValue({
      ...ficha,
      dadosCadastrais: {
        areaHectares: {
          ...area,
          valor: 12,
          origem: 'intermediario',
          confirmacao: 'confirmado-pelo-intermediario',
        },
      },
    });
    render(<App api={api} fichaInicial="f1" />);
    expect(await screen.findByText('Tenho dez hectares')).toBeTruthy();
    expect(screen.getByText('Rascunho')).toBeTruthy();
    vi.mocked(api.ouvirAudio).mockRejectedValue(
      new ErroDaApi('AUDIO_INDISPONIVEL', 'Áudio expirado'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ouvir áudio original' }));
    expect(await screen.findByText('Áudio original indisponível.')).toBeTruthy();
    expect(api.ouvirAudio).toHaveBeenCalledWith('f1', 'areaHectares');
    fireEvent.click(screen.getByRole('button', { name: 'Perguntar novamente' }));
    expect(await screen.findByText('Marcado para perguntar novamente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Confirmado pelo intermediário')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Área (ha)' }), {
      target: { value: '12' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar dado' }));
    await waitFor(() =>
      expect(api.registrarDado).toHaveBeenCalledWith('f1', 'areaHectares', 12, undefined),
    );
    expect(await screen.findByText('Intermediário')).toBeTruthy();
  });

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

const em = (dia: number, hora = 15) => `2026-11-${String(dia).padStart(2, '0')}T${hora}:00:00.000Z`;

const comConversa: FichaDetalheDto = {
  ...detalhe,
  aguardandoResposta: true,
  eventos: [
    { tipo: 'ficha-criada', em: em(28), autor: 'sistema', origem: 'whatsapp' },
    {
      tipo: 'mensagem-recebida',
      em: em(28, 16),
      autor: 'agricultor',
      formato: 'texto',
      texto: 'Bom dia',
      encaminhada: false,
    },
    {
      tipo: 'mensagem-recebida',
      em: em(28, 17),
      autor: 'agricultor',
      formato: 'transcricao',
      texto: 'não entendi o CAR',
      encaminhada: true,
    },
    {
      tipo: 'mensagem-enviada',
      em: em(28, 17),
      autor: 'sistema',
      texto: 'Vou chamar uma pessoa',
      automatica: true,
    },
    {
      tipo: 'etapa-alterada',
      em: em(29),
      autor: 'tecnico-exemplo',
      de: 'novo-lead',
      para: 'em-conferencia',
    },
    {
      tipo: 'documento-alterado',
      em: em(29),
      autor: 'outra-pessoa',
      documento: 'car',
      de: 'pendente',
      para: 'irregular',
      observacao: 'CAR suspenso',
    },
    {
      tipo: 'dado-alterado',
      em: em(29),
      autor: 'outra-pessoa',
      campo: 'areaHectares',
      acao: 'registrado',
    },
  ],
};

describe('Linha do tempo da ficha', () => {
  const abrir = async (ficha: FichaDetalheDto) => {
    const api = apiFalsa();
    vi.mocked(api.buscarFicha).mockResolvedValue(ficha);
    render(<App api={api} />);
    fireEvent.click(await screen.findByText('Ana Teste'));
    await screen.findByRole('list', { name: 'Linha do tempo' });
    return api;
  };
  const itens = () =>
    within(screen.getByRole('list', { name: 'Linha do tempo' })).getAllByRole('listitem');

  it('mostra mensagens (texto e transcrição), etapa, documento e campo, com autor e data', async () => {
    await abrir(comConversa);
    const texto = itens().map((li) => li.textContent);
    expect(texto).toHaveLength(7);
    expect(texto[1]).toContain('Mensagem recebida: Bom dia');
    expect(texto[1]).toContain('Agricultor(a)');
    expect(texto[1]).toContain('28/11/2026');
    expect(texto[2]).toContain('Áudio (transcrição, pode ter erros): não entendi o CAR');
    expect(texto[3]).toContain('Resposta automática: Vou chamar uma pessoa');
    expect(texto[3]).toContain('Sistema');
    expect(texto[4]).toContain('Etapa: Novo lead → Em conferência');
    expect(texto[4]).toContain('Você');
    expect(texto[5]).toContain('CAR: Pendente → Irregular (CAR suspenso)');
    expect(texto[5]).toContain('outra-pessoa');
    expect(texto[6]).toContain('Área (ha) informado');
  });

  it('destaca a mensagem encaminhada e avisa que falta resposta', async () => {
    await abrir(comConversa);
    const destacadas = itens().filter((li) => li.className === 'sem-resposta');
    expect(destacadas).toHaveLength(1);
    expect(destacadas[0]?.textContent).toContain('não entendi o CAR');
    expect(destacadas[0]?.textContent).toContain('Aguardando resposta');
    expect(screen.getByRole('status').textContent).toContain('ainda não foi respondida');
  });

  it('depois da resposta de uma pessoa não há destaque nem aviso', async () => {
    await abrir({
      ...comConversa,
      aguardandoResposta: false,
      eventos: [
        ...comConversa.eventos,
        {
          tipo: 'mensagem-enviada',
          em: em(30),
          autor: 'tecnico-exemplo',
          texto: 'Já estou vendo',
          automatica: false,
        },
      ],
    });
    expect(itens().some((li) => li.className === 'sem-resposta')).toBe(false);
    expect(screen.queryByRole('status')).toBeNull();
    expect(itens().at(-1)?.textContent).toContain('Mensagem enviada: Já estou vendo');
    expect(itens().at(-1)?.textContent).toContain('Você');
  });

  it('mostra que o bot está pausado e devolve a conversa a ele (#124)', async () => {
    const api = await abrir({ ...comConversa, botPausadoAte: '2099-01-01T00:00:00.000Z' });
    vi.mocked(api.devolverAoBot).mockResolvedValue({ ...comConversa, botPausadoAte: null });
    fireEvent.click(screen.getByRole('button', { name: 'Devolver ao bot' }));
    await vi.waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Devolver ao bot' })).toBeNull(),
    );
    expect(api.devolverAoBot).toHaveBeenCalledWith('f1');
  });

  it('a fila destaca a família que aguarda resposta', async () => {
    const api = apiFalsa();
    vi.mocked(api.listarFichas).mockResolvedValue([{ ...resumo, aguardandoResposta: true }]);
    render(<App api={api} />);
    expect((await screen.findByText(/Aguardando resposta/)).textContent).toContain('Aguardando');
    expect(screen.getByRole('row', { name: /Ana Teste/ }).className).toBe('sem-resposta');
  });

  it('o intermediário responde pelo painel; a resposta aparece e o campo é limpo', async () => {
    const api = await abrir(comConversa);
    const respondida: FichaDetalheDto = {
      ...comConversa,
      aguardandoResposta: false,
      eventos: [
        ...comConversa.eventos,
        {
          tipo: 'mensagem-enviada',
          em: em(30),
          autor: 'tecnico-exemplo',
          texto: 'Bom dia, Ana!',
          automatica: false,
        },
      ],
    };
    vi.mocked(api.responderAoAgricultor).mockResolvedValue(respondida);
    const campo = screen.getByLabelText('Responder pelo WhatsApp');
    const enviar = screen.getByRole('button', { name: 'Enviar' });
    expect((enviar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: 'Bom dia, Ana!' } });
    fireEvent.click(enviar);
    expect(await screen.findByText(/Mensagem enviada/)).toBeTruthy();
    expect(api.responderAoAgricultor).toHaveBeenCalledWith('f1', 'Bom dia, Ana!');
    expect((screen.getByLabelText('Responder pelo WhatsApp') as HTMLTextAreaElement).value).toBe(
      '',
    );
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('se o envio falhar, mostra o erro e mantém o texto digitado', async () => {
    const api = await abrir(comConversa);
    vi.mocked(api.responderAoAgricultor).mockRejectedValue(
      new ErroDaApi('MENSAGEM_VAZIA', 'Escreva a mensagem para a família'),
    );
    fireEvent.change(screen.getByLabelText('Responder pelo WhatsApp'), {
      target: { value: 'Oi' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Escreva a mensagem para a família',
    );
    expect((screen.getByLabelText('Responder pelo WhatsApp') as HTMLTextAreaElement).value).toBe(
      'Oi',
    );
  });

  it('resposta que chega depois de o usuário voltar para a fila não reabre a ficha antiga', async () => {
    const api = await abrir(comConversa);
    let concluir: (ficha: FichaDetalheDto) => void = () => {};
    vi.mocked(api.responderAoAgricultor).mockReturnValue(
      new Promise<FichaDetalheDto>((resolver) => {
        concluir = resolver;
      }),
    );
    fireEvent.change(screen.getByLabelText('Responder pelo WhatsApp'), { target: { value: 'Oi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    fireEvent.click(screen.getByRole('button', { name: /Voltar para a fila/ }));
    expect(await screen.findByRole('row', { name: /Ana Teste/ })).toBeTruthy();

    concluir(comConversa);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole('list', { name: 'Linha do tempo' })).toBeNull();
    expect(screen.getByRole('row', { name: /Ana Teste/ })).toBeTruthy();
  });
});

describe('Navegação lateral (#108)', () => {
  it('marca o destino atual e leva a cada tela existente', async () => {
    const api = apiFalsa();
    api.listarLeads = vi.fn().mockResolvedValue({ itens: [], diasParaAlerta: 3 });
    api.listarColegas = vi.fn().mockResolvedValue([]);
    render(<App api={api} />);
    const fichas = await screen.findByRole('button', { name: 'Fichas das famílias' });
    expect(fichas.getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'Caixa de leads' }));
    expect(
      (await screen.findByRole('button', { name: 'Caixa de leads' })).getAttribute('aria-current'),
    ).toBe('page');
    expect(fichas.getAttribute('aria-current')).toBeNull();
  });

  it('o item Fichas das famílias, com uma ficha aberta, volta à fila', async () => {
    const api = apiFalsa();
    render(<App api={api} />);
    fireEvent.click(await screen.findByText('Ana Teste'));
    await screen.findByLabelText('Situação de CPF');
    fireEvent.click(screen.getByRole('button', { name: 'Fichas das famílias' }));
    expect(await screen.findByText('Ana Teste')).toBeTruthy();
    expect(screen.queryByLabelText('Situação de CPF')).toBeNull();
  });

  it('recolhe o menu e lembra a escolha; sem armazenamento, só não lembra', async () => {
    window.localStorage.clear();
    const { unmount } = render(<App api={apiFalsa()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Recolher menu' }));
    // Recolhido, os destinos continuam com nome acessível.
    expect(screen.getByRole('button', { name: 'Caixa de leads' })).toBeTruthy();
    expect(window.localStorage.getItem('produdoc.menu-recolhido')).toBe('1');
    unmount();
    render(<App api={apiFalsa()} />);
    expect(await screen.findByRole('button', { name: 'Expandir menu' })).toBeTruthy();
    cleanup();
    window.localStorage.clear();

    const falha = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    render(<App api={apiFalsa()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Recolher menu' }));
    expect(screen.getByRole('button', { name: 'Expandir menu' })).toBeTruthy();
    falha.mockRestore();
  });
});

// @vitest-environment jsdom
import type {
  AcaoDeRegularizacaoDto,
  FichaDetalheDto,
  FichaResumoDto,
  ItemDoChecklistDto,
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
const gestora: UsuarioDto = {
  ...tecnica,
  id: 'gestora',
  nome: 'Gestora (demo)',
  papel: 'administrador-da-instituicao',
};
const colegas = [
  { id: 'colega', nome: 'Colega (demo)' },
  { id: 'gestora', nome: 'Gestora (demo)' },
  { id: 'tecnica', nome: 'Técnica (demo)' },
];

const item = (
  id: string,
  nome: string,
  extra: Partial<ItemDoChecklistDto> = {},
): ItemDoChecklistDto => ({
  id,
  requisitoId: id,
  origem: 'modelo',
  nome,
  nomeSimples: nome,
  descricao: '',
  camada: 4,
  orgaoEmissor: null,
  linkDeReferencia: null,
  validadeEmDias: null,
  situacao: 'pendente',
  atualizadoEm: AGORA,
  dispensa: null,
  ...extra,
});

const acao = (extra: Partial<AcaoDeRegularizacaoDto> = {}): AcaoDeRegularizacaoDto => ({
  id: 'a1',
  itemId: 'car',
  descricao: 'Acompanhar o CAR',
  responsavelId: 'colega',
  proximoPasso: 'Reunir documentos',
  dependeDe: 'instituicao',
  estado: 'em-andamento',
  acompanharEm: null,
  orgao: null,
  protocolo: null,
  dataDoProtocolo: null,
  conclusao: null,
  criadaEm: AGORA,
  atualizadaEm: AGORA,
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

const ficha = (extra: Partial<FichaDetalheDto> = {}): FichaDetalheDto => ({
  ...resumo,
  telefone: '5565999990001',
  cpfMascarado: null,
  checklist: {
    modeloId: 'm1',
    historico: [],
    itens: [
      item('cpf', 'CPF', { situacao: 'conferido', camada: 1 }),
      item('car', 'CAR', { situacao: 'irregular', observacao: 'CAR suspenso' }),
      item('embargo', 'Consulta de embargo'),
      item('licenca', 'Licença', {
        dispensa: { motivo: 'Não se aplica', por: 'tecnica', em: AGORA },
      }),
    ],
  },
  acoes: [],
  dadosCadastrais: {},
  eventos: [],
  criadaEm: AGORA,
  ...extra,
});

const apiCom = (f: FichaDetalheDto, usuario = tecnica): ClienteApi => {
  const api = clienteFalso();
  vi.mocked(api.usuarioAtual).mockResolvedValue(usuario);
  vi.mocked(api.listarFichas).mockResolvedValue([resumo]);
  vi.mocked(api.buscarFicha).mockResolvedValue(f);
  vi.mocked(api.listarColegas).mockResolvedValue(colegas);
  return api;
};

const abrir = async (f: FichaDetalheDto, usuario = tecnica) => {
  const api = apiCom(f, usuario);
  render(<App api={api} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
  await screen.findByRole('heading', { name: 'Ações de regularização' });
  return api;
};

const secao = () => within(screen.getByRole('region', { name: 'Ações de regularização' }));
const abertas = () => within(secao().getByRole('list', { name: 'Ações abertas' }));
const preencher = (rotulo: string, valor: string) =>
  fireEvent.change(secao().getByLabelText(rotulo), { target: { value: valor } });
const clicar = (nome: string) => fireEvent.click(secao().getByRole('button', { name: nome }));
const opcoes = (rotulo: string) =>
  [...(secao().getByLabelText(rotulo) as HTMLSelectElement).options].map((o) => o.textContent);

afterEach(cleanup);

describe('ações abertas na ficha', () => {
  it('mostra a pendência, o estado, o próximo passo e de quem depende', async () => {
    await abrir(
      ficha({
        acoes: [
          acao({
            acompanharEm: '2026-12-10',
            orgao: 'Órgão fictício',
            protocolo: 'P-1',
            dataDoProtocolo: '2026-11-27',
          }),
        ],
      }),
    );
    expect(await abertas().findByText('Instituição (Colega (demo))')).toBeTruthy();
    const texto = abertas().getByRole('listitem').textContent;
    for (const parte of [
      'CAR',
      'Documento: Irregular',
      'Acompanhar o CAR',
      'Estado: Em andamento',
      'Próximo passo: Reunir documentos',
      'Responsável: Colega (demo)',
      'Acompanhar em: 10/12/2026',
      'Órgão: Órgão fictício',
      'Protocolo: P-1',
      'Data do protocolo: 27/11/2026',
    ]) {
      expect(texto).toContain(parte);
    }
  });

  it.each([
    [{ dependeDe: 'familia' as const }, 'Família'],
    [{ dependeDe: 'terceiro' as const }, 'Terceiro'],
    [{ dependeDe: 'orgao' as const, orgao: 'Órgão fictício' }, 'Órgão (Órgão fictício)'],
    [{ dependeDe: 'orgao' as const }, 'Órgão'],
    [{ responsavelId: 'tecnica' }, 'Instituição (Você)'],
  ])('%o → depende de %s', async (extra, esperado) => {
    await abrir(ficha({ acoes: [acao(extra)] }));
    expect(abertas().getByText(esperado, { selector: 'strong' })).toBeTruthy();
  });

  it('sem os campos opcionais, não mostra rótulos vazios', async () => {
    await abrir(ficha({ acoes: [acao()] }));
    const texto = abertas().getByRole('listitem').textContent;
    expect(texto).not.toContain('Protocolo');
    expect(texto).not.toContain('Órgão:');
    expect(texto).not.toContain('Acompanhar em');
  });

  it('sem ação, avisa; concluída não aparece entre as abertas', async () => {
    await abrir(
      ficha({
        acoes: [
          acao({
            estado: 'concluida',
            conclusao: { justificativa: 'Resposta recebida', por: 'tecnica', em: AGORA },
          }),
        ],
      }),
    );
    expect(secao().getByText('Nenhuma ação aberta.')).toBeTruthy();
    expect(secao().queryByRole('list', { name: 'Ações abertas' })).toBeNull();
    const concluidas = within(secao().getByRole('list', { name: 'Ações concluídas' }));
    const texto = concluidas.getByRole('listitem').textContent;
    expect(texto).toContain('Concluída por Você');
    expect(texto).toContain('Justificativa: Resposta recebida');
    expect(texto).toContain('Documento: Irregular');
  });

  it('API anterior, sem o campo de ações: a ficha abre normalmente', async () => {
    const semAcoes = ficha();
    delete semAcoes.acoes;
    await abrir(semAcoes);
    expect(secao().getByText('Nenhuma ação aberta.')).toBeTruthy();
  });
});

describe('nova ação', () => {
  it('oferece só pendências e envia o que foi preenchido', async () => {
    const api = await abrir(ficha());
    vi.mocked(api.acoes.criar).mockResolvedValue(
      ficha({ acoes: [acao({ responsavelId: 'tecnica' })] }),
    );
    clicar('Nova ação');
    expect(opcoes('Pendência')).toEqual(['Escolha a pendência', 'CAR', 'Consulta de embargo']);
    preencher('Pendência', 'car');
    preencher('Descrição', ' Acompanhar o CAR ');
    preencher('Próximo passo', 'Reunir documentos');
    preencher('De quem depende a próxima providência', 'familia');
    preencher('Órgão (opcional)', 'Órgão fictício');
    preencher('Acompanhar em (opcional)', '2026-12-10');
    clicar('Salvar ação');
    await waitFor(() =>
      expect(api.acoes.criar).toHaveBeenCalledWith('f1', {
        itemId: 'car',
        descricao: 'Acompanhar o CAR',
        proximoPasso: 'Reunir documentos',
        responsavelId: 'tecnica',
        dependeDe: 'familia',
        orgao: 'Órgão fictício',
        acompanharEm: '2026-12-10',
      }),
    );
    expect(await abertas().findByRole('listitem')).toBeTruthy();
    expect(secao().queryByRole('button', { name: 'Salvar ação' })).toBeNull();
  });

  it('intermediário só pode ser ele mesmo o responsável', async () => {
    const api = await abrir(ficha());
    clicar('Nova ação');
    await waitFor(() => expect(api.listarColegas).toHaveBeenCalled());
    expect(opcoes('Responsável')).toEqual(['Você']);
  });

  it('se a lista de colegas falhar, a tela segue utilizável e a falha não vira alerta global', async () => {
    const api = apiCom(ficha({ acoes: [acao({ responsavelId: 'inativo' })] }), gestora);
    vi.mocked(api.listarColegas).mockRejectedValue(new Error('Sem conexão'));
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
    await screen.findByRole('heading', { name: 'Ações de regularização' });
    // Ao abrir a ficha: nomes de reserva (o id) e nenhum alerta.
    await waitFor(() => expect(api.listarColegas).toHaveBeenCalled());
    expect(abertas().getByText('Instituição (inativo)')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    // O administrador ainda cria a ação, só sem a lista para escolher outra pessoa.
    vi.mocked(api.acoes.criar).mockResolvedValue(ficha({ acoes: [acao()] }));
    clicar('Nova ação');
    expect(await secao().findByText(/lista de colegas/)).toBeTruthy();
    expect(opcoes('Responsável')).toEqual(['Você']);
    preencher('Pendência', 'car');
    preencher('Descrição', 'Acompanhar o CAR');
    preencher('Próximo passo', 'Reunir documentos');
    clicar('Salvar ação');
    await waitFor(() =>
      expect(api.acoes.criar).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({ responsavelId: 'gestora' }),
      ),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('se a lista de colegas falhar com a sessão vencida, volta para a entrada', async () => {
    const api = apiCom(ficha({ acoes: [acao()] }));
    vi.mocked(api.listarColegas).mockRejectedValue(
      new ErroDaApi('SESSAO_INVALIDA', 'Entre novamente'),
    );
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('o administrador escolhe um colega', async () => {
    await abrir(ficha(), gestora);
    clicar('Nova ação');
    await secao().findByRole('option', { name: 'Colega (demo)' });
    expect(opcoes('Responsável')).toEqual(['Você', 'Colega (demo)', 'Técnica (demo)']);
  });

  it('mostra a recusa da API no campo e mantém o que foi digitado', async () => {
    const api = await abrir(ficha());
    vi.mocked(api.acoes.criar).mockRejectedValue(
      new ErroDaApi('DESCRICAO_OBRIGATORIA', 'Descreva a ação'),
    );
    clicar('Nova ação');
    preencher('Pendência', 'car');
    preencher('Próximo passo', 'Reunir documentos');
    fireEvent.submit(secao().getByRole('form', { name: 'Nova ação' }));
    expect(await secao().findByText('Descreva a ação')).toBeTruthy();
    expect((secao().getByLabelText('Próximo passo') as HTMLInputElement).value).toBe(
      'Reunir documentos',
    );
  });

  it('cancelar fecha o formulário sem enviar', async () => {
    const api = await abrir(ficha());
    clicar('Nova ação');
    clicar('Cancelar');
    expect(secao().getByRole('button', { name: 'Nova ação' })).toBeTruthy();
    expect(api.acoes.criar).not.toHaveBeenCalled();
  });

  it('sem pendência no checklist, não oferece criar', async () => {
    await abrir(
      ficha({
        checklist: {
          modeloId: 'm1',
          historico: [],
          itens: [item('cpf', 'CPF', { situacao: 'conferido' })],
        },
      }),
    );
    expect(secao().queryByRole('button', { name: 'Nova ação' })).toBeNull();
    expect(secao().getByText(/Não há pendência/)).toBeTruthy();
  });
});

describe('quem não pode registrar', () => {
  it('ficha da fila geral: explica e não mostra botões', async () => {
    await abrir(ficha({ instituicaoId: null, intermediarioId: null }));
    expect(secao().getByText(/ainda está na fila geral/)).toBeTruthy();
    expect(secao().queryByRole('button')).toBeNull();
  });

  it('lead com um colega: só leitura para quem não é administrador', async () => {
    await abrir(ficha({ etapa: 'novo-lead', intermediarioId: 'colega', acoes: [acao()] }));
    expect(secao().getByText(/está com outra pessoa/)).toBeTruthy();
    expect(secao().queryByRole('button')).toBeNull();
    expect(abertas().getByRole('listitem')).toBeTruthy();
  });

  it('o administrador registra mesmo no lead de um colega', async () => {
    await abrir(ficha({ etapa: 'novo-lead', intermediarioId: 'colega' }), gestora);
    expect(secao().getByRole('button', { name: 'Nova ação' })).toBeTruthy();
  });
});

describe('editar', () => {
  it('envia só o que mudou; apagar um opcional manda null', async () => {
    const api = await abrir(ficha({ acoes: [acao({ protocolo: 'P-1' })] }));
    vi.mocked(api.acoes.alterar).mockResolvedValue(ficha({ acoes: [acao()] }));
    clicar('Editar');
    preencher('Próximo passo', 'Protocolar o pedido');
    preencher('Protocolo (opcional)', '');
    clicar('Salvar ação');
    await waitFor(() =>
      expect(api.acoes.alterar).toHaveBeenCalledWith('f1', 'a1', {
        proximoPasso: 'Protocolar o pedido',
        protocolo: null,
      }),
    );
  });

  it('sem mudança, não chama a API', async () => {
    const api = await abrir(ficha({ acoes: [acao()] }));
    clicar('Editar');
    clicar('Salvar ação');
    await waitFor(() => expect(secao().queryByRole('button', { name: 'Salvar ação' })).toBeNull());
    expect(api.acoes.alterar).not.toHaveBeenCalled();
  });

  it('aguardando órgão, a dependência não é editável nem enviada', async () => {
    const api = await abrir(
      ficha({ acoes: [acao({ estado: 'aguardando-orgao', dependeDe: 'orgao' })] }),
    );
    vi.mocked(api.acoes.alterar).mockResolvedValue(ficha());
    clicar('Editar');
    const dependencia = secao().getByLabelText(
      'De quem depende a próxima providência',
    ) as HTMLSelectElement;
    expect(dependencia.disabled).toBe(true);
    preencher('Descrição', 'Outra descrição');
    clicar('Salvar ação');
    await waitFor(() =>
      expect(api.acoes.alterar).toHaveBeenCalledWith('f1', 'a1', { descricao: 'Outra descrição' }),
    );
  });
});

describe('andamento, conclusão e reabertura', () => {
  it.each([
    ['a-iniciar', ['Em andamento', 'Aguardando órgão', 'Concluída']],
    ['em-andamento', ['Aguardando órgão', 'Concluída']],
    ['aguardando-orgao', ['Em andamento', 'Concluída']],
  ] as const)('de %s oferece %o', async (estado, destinos) => {
    await abrir(ficha({ acoes: [acao({ estado })] }));
    clicar('Atualizar andamento');
    expect(opcoes('Novo estado')).toEqual(['Escolha o novo estado', ...destinos]);
  });

  it('concluir pede a justificativa e avisa que não confere o documento', async () => {
    const api = await abrir(ficha({ acoes: [acao()] }));
    vi.mocked(api.acoes.mudarEstado).mockResolvedValue(
      ficha({
        acoes: [
          acao({
            estado: 'concluida',
            conclusao: { justificativa: 'Recebido', por: 'tecnica', em: AGORA },
          }),
        ],
      }),
    );
    clicar('Atualizar andamento');
    expect(secao().queryByText(/não confere o documento/)).toBeNull();
    preencher('Novo estado', 'concluida');
    expect(secao().getByText(/não confere o documento/)).toBeTruthy();
    const justificativa = secao().getByLabelText(
      'Justificativa ou evidência da conclusão',
    ) as HTMLTextAreaElement;
    expect(justificativa.required).toBe(true);
    preencher('Justificativa ou evidência da conclusão', 'Recebido');
    clicar('Registrar');
    await waitFor(() =>
      expect(api.acoes.mudarEstado).toHaveBeenCalledWith('f1', 'a1', {
        estado: 'concluida',
        justificativa: 'Recebido',
      }),
    );
    expect(await secao().findByRole('list', { name: 'Ações concluídas' })).toBeTruthy();
    // O documento segue como estava.
    expect((screen.getByLabelText('Situação de CAR') as HTMLSelectElement).value).toBe('irregular');
    expect(api.atualizarDocumento).not.toHaveBeenCalled();
  });

  it('nas outras mudanças a observação é opcional', async () => {
    const api = await abrir(ficha({ acoes: [acao()] }));
    vi.mocked(api.acoes.mudarEstado).mockResolvedValue(ficha());
    clicar('Atualizar andamento');
    preencher('Novo estado', 'aguardando-orgao');
    expect((secao().getByLabelText('Observação (opcional)') as HTMLTextAreaElement).required).toBe(
      false,
    );
    clicar('Registrar');
    await waitFor(() =>
      expect(api.acoes.mudarEstado).toHaveBeenCalledWith('f1', 'a1', {
        estado: 'aguardando-orgao',
      }),
    );
  });

  it('reabre uma ação concluída', async () => {
    const concluida = acao({
      estado: 'concluida',
      conclusao: { justificativa: 'Recebido', por: 'colega', em: AGORA },
    });
    const api = await abrir(ficha({ acoes: [concluida] }));
    vi.mocked(api.acoes.mudarEstado).mockResolvedValue(ficha({ acoes: [acao()] }));
    clicar('Reabrir');
    expect(opcoes('Novo estado')).toEqual([
      'Escolha o novo estado',
      'Em andamento',
      'Aguardando órgão',
    ]);
    preencher('Novo estado', 'em-andamento');
    preencher('Observação (opcional)', 'Voltou a pendência');
    clicar('Registrar');
    await waitFor(() =>
      expect(api.acoes.mudarEstado).toHaveBeenCalledWith('f1', 'a1', {
        estado: 'em-andamento',
        justificativa: 'Voltou a pendência',
      }),
    );
    expect(await abertas().findByRole('listitem')).toBeTruthy();
  });

  it('sessão vencida ao registrar volta para a tela de entrada', async () => {
    const api = await abrir(ficha({ acoes: [acao()] }));
    vi.mocked(api.acoes.mudarEstado).mockRejectedValue(
      new ErroDaApi('SESSAO_INVALIDA', 'Entre novamente'),
    );
    clicar('Atualizar andamento');
    preencher('Novo estado', 'aguardando-orgao');
    clicar('Registrar');
    expect(await screen.findByRole('button', { name: 'Entrar' })).toBeTruthy();
  });
});

describe('ações na linha do tempo', () => {
  it('descreve criação, alteração, mudança de estado, conclusão e reabertura', async () => {
    const base = { em: AGORA, autor: 'tecnica', acaoId: 'a1', itemId: 'car' };
    await abrir(
      ficha({
        acoes: [acao()],
        eventos: [
          { tipo: 'acao-criada', ...base, descricao: 'Acompanhar o CAR' },
          {
            tipo: 'acao-alterada',
            ...base,
            alteracoes: [
              { campo: 'dependeDe', de: 'instituicao', para: 'familia' },
              { campo: 'acompanharEm', de: null, para: '2026-12-10' },
              { campo: 'protocolo', de: 'P-1', para: null },
            ],
          },
          { tipo: 'estado-da-acao-alterado', ...base, de: 'a-iniciar', para: 'em-andamento' },
          {
            tipo: 'estado-da-acao-alterado',
            ...base,
            de: 'em-andamento',
            para: 'concluida',
            justificativa: 'Recebido',
          },
          {
            tipo: 'estado-da-acao-alterado',
            ...base,
            de: 'concluida',
            para: 'em-andamento',
            justificativa: 'Voltou',
          },
        ],
      }),
    );
    const linhas = within(screen.getByRole('list', { name: 'Linha do tempo' }))
      .getAllByRole('listitem')
      .map((li) => li.querySelector('p')?.textContent);
    expect(linhas).toEqual([
      'Ação criada (CAR): Acompanhar o CAR',
      'Ação “Acompanhar o CAR” (CAR) alterada. De quem depende: Instituição → Família; Acompanhar em: — → 10/12/2026; Protocolo: P-1 → —',
      'Ação “Acompanhar o CAR” (CAR): A iniciar → Em andamento',
      'Ação “Acompanhar o CAR” (CAR) concluída: Recebido',
      'Ação “Acompanhar o CAR” (CAR) reaberta: Concluída → Em andamento (Voltou)',
    ]);
  });

  const trocasDeResponsavel = (...pares: [string | null, string | null][]) =>
    ficha({
      acoes: [acao()],
      eventos: pares.map(([de, para]) => ({
        tipo: 'acao-alterada' as const,
        em: AGORA,
        autor: 'tecnica',
        acaoId: 'a1',
        itemId: 'car',
        alteracoes: [{ campo: 'responsavelId' as const, de, para }],
      })),
    });
  const textoDaLinha = (i: number) => {
    const linhas = within(screen.getByRole('list', { name: 'Linha do tempo' })).getAllByRole(
      'listitem',
    );
    return linhas[i]?.querySelector('p')?.textContent;
  };

  it('mostra os nomes de quem assumiu a ação, e não os ids', async () => {
    await abrir(trocasDeResponsavel(['colega', 'tecnica'], ['tecnica', 'gestora']));
    await waitFor(() =>
      expect(textoDaLinha(1)).toBe(
        'Ação “Acompanhar o CAR” (CAR) alterada. Responsável: Você → Gestora (demo)',
      ),
    );
    expect(textoDaLinha(0)).toBe(
      'Ação “Acompanhar o CAR” (CAR) alterada. Responsável: Colega (demo) → Você',
    );
  });

  it('pessoa que não está na lista (inativa) aparece pelo id, sem quebrar', async () => {
    await abrir(trocasDeResponsavel(['inativo', 'colega']));
    await waitFor(() => expect(textoDaLinha(0)).toContain('Colega (demo)'));
    expect(textoDaLinha(0)).toBe(
      'Ação “Acompanhar o CAR” (CAR) alterada. Responsável: inativo → Colega (demo)',
    );
  });

  it('sem a lista de colegas, mostra o id e não levanta alerta', async () => {
    const api = apiCom(trocasDeResponsavel(['colega', 'tecnica']));
    vi.mocked(api.listarColegas).mockRejectedValue(new Error('Sem conexão'));
    render(<App api={api} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
    await screen.findByRole('heading', { name: 'Ações de regularização' });
    await waitFor(() => expect(api.listarColegas).toHaveBeenCalled());
    expect(textoDaLinha(0)).toBe(
      'Ação “Acompanhar o CAR” (CAR) alterada. Responsável: colega → Você',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

// @vitest-environment jsdom
import type {
  FichaDetalheDto,
  FichaResumoDto,
  ImpedimentoDto,
  ItemDoChecklistDto,
  ResumoDeImpedimentosDto,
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

const impedimento = (extra: Partial<ImpedimentoDto> = {}): ImpedimentoDto => ({
  id: 'i1',
  tipo: 'garantia-a-avaliar',
  origem: 'consultor',
  estado: 'a-avaliar',
  justificativa: 'Produtor não soube dizer',
  responsavelId: 'colega',
  proximoPasso: 'Perguntar à instituição',
  criadoPor: 'tecnica',
  criadoEm: AGORA,
  atualizadoEm: AGORA,
  fechamento: null,
  ...extra,
});

const resumo = (extra: Partial<ResumoDeImpedimentosDto> = {}): ResumoDeImpedimentosDto => ({
  prontidaoDocumental: 'com-a-familia',
  atendimentoImpedido: false,
  abertos: 0,
  fechados: 0,
  impedimentos: [],
  ...extra,
});

const ficha0: FichaResumoDto = {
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
  ...ficha0,
  telefone: '5565999990001',
  cpfMascarado: null,
  checklist: {
    modeloId: 'm1',
    historico: [],
    itens: [item('cpf', 'CPF', { situacao: 'conferido', camada: 1 }), item('car', 'CAR')],
  },
  acoes: [],
  impedimentos: [],
  resumoDeImpedimentos: resumo(),
  dadosCadastrais: {},
  eventos: [],
  criadaEm: AGORA,
  ...extra,
});

const apiCom = (f: FichaDetalheDto, usuario = tecnica): ClienteApi => {
  const api = clienteFalso();
  vi.mocked(api.usuarioAtual).mockResolvedValue(usuario);
  vi.mocked(api.listarFichas).mockResolvedValue([ficha0]);
  vi.mocked(api.buscarFicha).mockResolvedValue(f);
  vi.mocked(api.listarColegas).mockResolvedValue(colegas);
  return api;
};

const abrir = async (f: FichaDetalheDto, usuario = tecnica) => {
  const api = apiCom(f, usuario);
  render(<App api={api} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ana Teste' }));
  await screen.findByRole('heading', { name: 'Impedimentos além da documentação' });
  return api;
};

const secao = () =>
  within(screen.getByRole('region', { name: 'Impedimentos além da documentação' }));
const abertos = () => within(secao().getByRole('list', { name: 'Impedimentos abertos' }));
const preencher = (rotulo: string, valor: string) =>
  fireEvent.change(secao().getByLabelText(rotulo), { target: { value: valor } });
const clicar = (nome: string) => fireEvent.click(secao().getByRole('button', { name: nome }));
const opcoes = (rotulo: string) =>
  [...(secao().getByLabelText(rotulo) as HTMLSelectElement).options].map((o) => o.textContent);

afterEach(cleanup);

describe('impedimentos na ficha', () => {
  it('mostra tipo, origem, estado, justificativa, responsável, próximo passo e autor', async () => {
    await abrir(
      ficha({
        impedimentos: [impedimento()],
        resumoDeImpedimentos: resumo({ abertos: 1 }),
      }),
    );
    expect(await abertos().findByText('Responsável: Colega (demo)')).toBeTruthy();
    const texto = abertos().getByRole('listitem').textContent;
    for (const parte of [
      'Garantia a avaliar',
      'Origem: Consultor',
      'Estado: A avaliar',
      'Justificativa: Produtor não soube dizer',
      'Próximo passo: Perguntar à instituição',
      'Registrado por Você',
    ]) {
      expect(texto).toContain(parte);
    }
  });

  it('distingue prontidão documental de liberação de crédito', async () => {
    await abrir(
      ficha({
        impedimentos: [impedimento({ estado: 'ativo' })],
        resumoDeImpedimentos: resumo({
          prontidaoDocumental: 'concluido',
          atendimentoImpedido: true,
          abertos: 1,
        }),
      }),
    );
    const texto = secao().getByRole('status').textContent;
    expect(texto).toContain('Prontidão documental: documentos conferidos');
    expect(texto).toContain('Atendimento impedido');
    expect(secao().getByText(/não é liberação de crédito/)).toBeTruthy();
    expect(secao().getByText(/decisão sobre o crédito é da instituição/)).toBeTruthy();
  });

  it('sem impedimento ativo, não diz que o crédito está liberado', async () => {
    await abrir(ficha());
    expect(secao().getByRole('status').textContent).toContain('Nenhum impedimento ativo');
    expect(secao().getByRole('status').textContent).not.toMatch(/liberad|aprovad/i);
    expect(secao().getByText('Nenhum impedimento aberto.')).toBeTruthy();
  });

  it('múltiplos impedimentos aparecem juntos; fechados ficam à parte, com o fechamento', async () => {
    await abrir(
      ficha({
        impedimentos: [
          impedimento({ id: 'a' }),
          impedimento({ id: 'b', tipo: 'valor-disponivel-insuficiente', estado: 'ativo' }),
          impedimento({
            id: 'c',
            tipo: 'garantia-insuficiente-ou-recusada',
            origem: 'retorno-da-instituicao',
            estado: 'resolvido',
            justificativa: 'Agência informou que não basta',
            fechamento: {
              estado: 'resolvido',
              origem: 'retorno-da-instituicao',
              justificativa: 'Nova avaliação registrada',
              por: 'gestora',
              em: AGORA,
            },
          }),
        ],
        resumoDeImpedimentos: resumo({ abertos: 2, fechados: 1, atendimentoImpedido: true }),
      }),
    );
    expect(abertos().getAllByRole('listitem')).toHaveLength(2);
    const fechados = within(secao().getByRole('list', { name: 'Impedimentos fechados' }));
    const texto = fechados.getByRole('listitem').textContent;
    // A avaliação anterior continua visível ao lado do fechamento.
    expect(texto).toContain('Justificativa: Agência informou que não basta');
    expect(texto).toContain('Resolvido por');
    expect(texto).toContain('Nova avaliação registrada');
  });

  it('API anterior, sem os campos: a ficha abre normalmente', async () => {
    const antiga = ficha();
    delete antiga.impedimentos;
    delete antiga.resumoDeImpedimentos;
    await abrir(antiga);
    expect(secao().getByText('Nenhum impedimento aberto.')).toBeTruthy();
  });
});

describe('novo impedimento', () => {
  it('cenário A: registra garantia a avaliar enquanto a documentação segue pendente', async () => {
    const api = await abrir(ficha());
    vi.mocked(api.impedimentos.registrar).mockResolvedValue(
      ficha({ impedimentos: [impedimento({ responsavelId: 'tecnica' })] }),
    );
    clicar('Novo impedimento');
    preencher('Tipo', 'garantia-a-avaliar');
    preencher('Origem da informação', 'consultor');
    preencher('Próximo passo', ' Perguntar à instituição ');
    clicar('Registrar impedimento');
    await waitFor(() =>
      expect(api.impedimentos.registrar).toHaveBeenCalledWith('f1', {
        tipo: 'garantia-a-avaliar',
        origem: 'consultor',
        proximoPasso: 'Perguntar à instituição',
        responsavelId: 'tecnica',
      }),
    );
    expect(await abertos().findByText(/Garantia a avaliar/)).toBeTruthy();
    expect(secao().queryByRole('form', { name: 'Novo impedimento' })).toBeNull();
  });

  it('permite escolher o estado inicial; sem escolha, a API decide', async () => {
    const api = await abrir(ficha());
    vi.mocked(api.impedimentos.registrar).mockResolvedValue(ficha());
    clicar('Novo impedimento');
    expect(opcoes('Estado inicial').slice(1)).toEqual(['A avaliar', 'Ativo']);
    preencher('Tipo', 'aguardando-analise');
    preencher('Origem da informação', 'consultor');
    preencher('Estado inicial', 'ativo');
    preencher('Próximo passo', 'Aguardar a análise');
    clicar('Registrar impedimento');
    await waitFor(() =>
      expect(api.impedimentos.registrar).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({ tipo: 'aguardando-analise', estado: 'ativo' }),
      ),
    );
  });

  it('oferece só tipos de registro: não há "sem garantia"', async () => {
    await abrir(ficha());
    clicar('Novo impedimento');
    const tipos = opcoes('Tipo').join('|');
    expect(tipos).toContain('Garantia não informada');
    expect(tipos).toContain('Garantia a avaliar');
    expect(tipos).not.toMatch(/sem garantia|aceita|aprovad/i);
  });

  it('justificativa é obrigatória só no tipo "outro"', async () => {
    await abrir(ficha());
    clicar('Novo impedimento');
    const campo = () => secao().getByLabelText(/^Justificativa/) as HTMLTextAreaElement;
    expect(campo().required).toBe(false);
    preencher('Tipo', 'outro');
    expect(campo().required).toBe(true);
  });

  it('cenário E: valor insuficiente é registrado como necessidade de revisão, sem recomendar nada', async () => {
    const api = await abrir(ficha());
    vi.mocked(api.impedimentos.registrar).mockResolvedValue(ficha());
    clicar('Novo impedimento');
    preencher('Tipo', 'valor-disponivel-insuficiente');
    preencher('Origem da informação', 'relato-do-produtor');
    preencher('Próximo passo', 'Revisar o projeto com o responsável');
    clicar('Registrar impedimento');
    await waitFor(() =>
      expect(api.impedimentos.registrar).toHaveBeenCalledWith(
        'f1',
        expect.objectContaining({
          tipo: 'valor-disponivel-insuficiente',
          origem: 'relato-do-produtor',
        }),
      ),
    );
    expect(secao().queryByText(/contrat|aprovação|recomend/i)).toBeNull();
  });

  it('mostra o erro do campo quando a API recusa a origem', async () => {
    const api = await abrir(ficha());
    vi.mocked(api.impedimentos.registrar).mockRejectedValue(
      new ErroDaApi('ORIGEM_INCOMPATIVEL', 'Só vale como informação da instituição', []),
    );
    clicar('Novo impedimento');
    preencher('Tipo', 'garantia-insuficiente-ou-recusada');
    preencher('Origem da informação', 'consultor');
    preencher('Próximo passo', 'Conversar com a agência');
    clicar('Registrar impedimento');
    expect(await secao().findByText('Só vale como informação da instituição')).toBeTruthy();
  });

  it('o administrador escolhe um colega como responsável; o intermediário só a si', async () => {
    await abrir(ficha(), gestora);
    clicar('Novo impedimento');
    await waitFor(() =>
      expect(opcoes('Responsável')).toEqual(['Você', 'Colega (demo)', 'Técnica (demo)']),
    );
    cleanup();
    await abrir(ficha(), tecnica);
    clicar('Novo impedimento');
    expect(opcoes('Responsável')).toEqual(['Você']);
  });

  it('ficha da fila geral e lead de colega: explica e não oferece o registro', async () => {
    await abrir(ficha({ instituicaoId: null }));
    expect(secao().getByText(/fila geral/)).toBeTruthy();
    expect(secao().queryByRole('button', { name: 'Novo impedimento' })).toBeNull();
    cleanup();
    await abrir(ficha({ etapa: 'novo-lead', intermediarioId: 'colega' }));
    expect(secao().getByText(/outra pessoa da instituição/)).toBeTruthy();
    expect(secao().queryByRole('button', { name: 'Novo impedimento' })).toBeNull();
  });
});

describe('atualizar estado', () => {
  const comAberto = (extra: Partial<ImpedimentoDto> = {}) =>
    ficha({
      impedimentos: [impedimento(extra)],
      resumoDeImpedimentos: resumo({ abertos: 1 }),
    });

  it('cenário F: resolve com o retorno da instituição e a origem informada', async () => {
    const api = await abrir(
      comAberto({
        tipo: 'garantia-insuficiente-ou-recusada',
        origem: 'retorno-da-instituicao',
        estado: 'ativo',
      }),
    );
    vi.mocked(api.impedimentos.mudarEstado).mockResolvedValue(ficha());
    clicar('Atualizar estado');
    expect(opcoes('Novo estado')).toEqual([
      'Escolha o novo estado',
      'A avaliar',
      'Resolvido',
      'Descartado',
    ]);
    preencher('Novo estado', 'resolvido');
    preencher('Origem da informação', 'retorno-da-instituicao');
    preencher('Retorno ou motivo', ' Nova avaliação registrada ');
    clicar('Registrar');
    await waitFor(() =>
      expect(api.impedimentos.mudarEstado).toHaveBeenCalledWith('f1', 'i1', {
        estado: 'resolvido',
        origem: 'retorno-da-instituicao',
        justificativa: 'Nova avaliação registrada',
      }),
    );
  });

  it('resolver e descartar exigem o retorno ou o motivo; ativar não', async () => {
    await abrir(comAberto());
    clicar('Atualizar estado');
    const campo = () => secao().getByLabelText(/^Retorno ou motivo/) as HTMLTextAreaElement;
    preencher('Novo estado', 'ativo');
    expect(campo().required).toBe(false);
    preencher('Novo estado', 'descartado');
    expect(campo().required).toBe(true);
  });

  it('reabrir um impedimento fechado', async () => {
    const api = await abrir(
      ficha({
        impedimentos: [
          impedimento({
            estado: 'resolvido',
            fechamento: {
              estado: 'resolvido',
              origem: 'consultor',
              justificativa: 'Ok',
              por: 'tecnica',
              em: AGORA,
            },
          }),
        ],
      }),
    );
    vi.mocked(api.impedimentos.mudarEstado).mockResolvedValue(comAberto());
    clicar('Reabrir');
    expect(opcoes('Novo estado')).toEqual(['Escolha o novo estado', 'A avaliar', 'Ativo']);
  });
});

describe('editar responsável e próximo passo', () => {
  it('envia só o que mudou', async () => {
    const api = await abrir(
      ficha({ impedimentos: [impedimento()], resumoDeImpedimentos: resumo({ abertos: 1 }) }),
    );
    vi.mocked(api.impedimentos.alterar).mockResolvedValue(ficha());
    clicar('Editar');
    preencher('Próximo passo', 'Aguardar a agência');
    clicar('Salvar');
    await waitFor(() =>
      expect(api.impedimentos.alterar).toHaveBeenCalledWith('f1', 'i1', {
        proximoPasso: 'Aguardar a agência',
      }),
    );
  });

  it('sem mudança, fecha o formulário sem chamar a API', async () => {
    const api = await abrir(
      ficha({ impedimentos: [impedimento()], resumoDeImpedimentos: resumo({ abertos: 1 }) }),
    );
    clicar('Editar');
    clicar('Salvar');
    expect(api.impedimentos.alterar).not.toHaveBeenCalled();
    expect(secao().queryByRole('form', { name: 'Editar impedimento' })).toBeNull();
  });
});

describe('linha do tempo', () => {
  it('mostra registro, mudança e fechamento com a origem da informação', async () => {
    await abrir(
      ficha({
        impedimentos: [impedimento()],
        eventos: [
          {
            tipo: 'impedimento-registrado',
            em: AGORA,
            autor: 'tecnica',
            impedimentoId: 'i1',
            impedimento: 'garantia-insuficiente-ou-recusada',
            origem: 'retorno-da-instituicao',
            estado: 'ativo',
            justificativa: 'Agência informou que não basta',
          },
          {
            tipo: 'impedimento-alterado',
            em: AGORA,
            autor: 'tecnica',
            impedimentoId: 'i1',
            impedimento: 'garantia-insuficiente-ou-recusada',
            alteracoes: [{ campo: 'responsavelId', de: 'tecnica', para: 'colega' }],
          },
          {
            tipo: 'estado-do-impedimento-alterado',
            em: AGORA,
            autor: 'gestora',
            impedimentoId: 'i1',
            impedimento: 'garantia-insuficiente-ou-recusada',
            de: 'ativo',
            para: 'resolvido',
            origem: 'retorno-da-instituicao',
            justificativa: 'Nova avaliação registrada',
          },
        ],
      }),
    );
    const linha = within(screen.getByRole('list', { name: 'Linha do tempo' }));
    const itens = () => linha.getAllByRole('listitem').map((i) => i.textContent ?? '');
    // O nome do colega chega depois, com a lista carregada.
    await waitFor(() => expect(itens()[1]).toContain('Responsável: Você → Colega (demo)'));
    expect(itens()[0]).toContain('Impedimento registrado (Garantia insuficiente ou recusada');
    expect(itens()[0]).toContain(
      'informado por retorno da instituição: Agência informou que não basta',
    );
    expect(itens()[2]).toContain('Ativo → Resolvido, informado por retorno da instituição');
    expect(itens()[2]).toContain('Nova avaliação registrada');
  });
});

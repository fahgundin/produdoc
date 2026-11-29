import {
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import { CarregarCatalogoInicial } from '@produdoc/aplicacao';
import {
  AcessosDaFichaSchema,
  AndamentoDasAcoesSchema,
  CampoAlteravelDaAcaoSchema,
  DependenciaDaAcaoSchema,
  ErroSchema,
  EstadoDaAcaoSchema,
  FichaDetalheSchema,
  SessaoSchema,
  TAMANHOS_MAXIMOS_DA_ACAO as TAMANHOS_DO_CONTRATO,
} from '@produdoc/contratos';
import {
  CAMPOS_ALTERAVEIS_DA_ACAO,
  DEPENDENCIAS_DA_ACAO,
  ESTADOS_DA_ACAO,
  TAMANHOS_MAXIMOS_DA_ACAO,
} from '@produdoc/dominio';
import type { InjectOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { montarApp } from '../src/composicao';
import {
  carregarDadosFicticios,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';

const EMAILS = {
  tecnica: 'tecnica@cooperativa-exemplo.org',
  gestora: 'gestora@cooperativa-exemplo.org',
  empaer: 'tecnico@empaer-exemplo.org',
} as const;
type Quem = keyof typeof EMAILS;

/**
 * Dados fictícios: `demo-1` é da cooperativa (CAR pendente, CPF conferido), `demo-2` é da Empaer e
 * `demo-3` é lead da fila geral com o CAR irregular.
 */
const montar = async () => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const requisitos = new RepositorioDeRequisitosEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const mensageiro = new MensageiroEspiao();
  const agora = new Date('2026-11-28T12:00:00Z');
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(agora)).executar();
  await carregarDadosFicticios(repositorio, requisitos, agora);
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app } = montarApp({
    repositorio,
    requisitos,
    usuarios,
    cifrador,
    mensageiro,
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(new Date('2026-11-29T12:00:00Z')),
    log: false,
  });
  const tokens = new Map<Quem, string>();
  const pedir = async (opcoes: InjectOptions, quem: Quem = 'tecnica') => {
    if (!tokens.has(quem)) {
      const r = await app.inject({
        method: 'POST',
        url: '/sessoes',
        payload: { email: EMAILS[quem], senha: SENHA_DE_DEMONSTRACAO },
      });
      tokens.set(quem, SessaoSchema.parse(r.json()).token);
    }
    return app.inject({ ...opcoes, headers: { authorization: `Bearer ${tokens.get(quem)!}` } });
  };
  const ficha = async (id = 'demo-1', quem: Quem = 'tecnica') =>
    FichaDetalheSchema.parse((await pedir({ url: `/fichas/${id}` }, quem)).json());
  const criar = (extra: object = {}, quem: Quem = 'tecnica', id = 'demo-1') =>
    pedir({ method: 'POST', url: `/fichas/${id}/acoes`, payload: { ...NOVA, ...extra } }, quem);
  /** Cria a ação e devolve o id e atalhos para ela. */
  const comAcao = async (extra: object = {}) => {
    const r = await criar(extra);
    const id = FichaDetalheSchema.parse(r.json()).acoes![0]!.id;
    const url = `/fichas/demo-1/acoes/${id}`;
    const alterar = (payload: object, quem: Quem = 'tecnica') =>
      pedir({ method: 'PUT', url, payload }, quem);
    const mudarEstado = (payload: object, quem: Quem = 'tecnica') =>
      pedir({ method: 'PUT', url: `${url}/estado`, payload }, quem);
    return { id, alterar, mudarEstado };
  };
  return { app, pedir, ficha, criar, comAcao, mensageiro };
};

const NOVA = {
  itemId: 'car',
  descricao: 'Acompanhar o CAR',
  proximoPasso: 'Reunir documentos',
};

const recusa = (r: { statusCode: number; json: () => unknown }) => [
  r.statusCode,
  ErroSchema.parse(r.json()).codigo,
];

describe('contrato × domínio das ações', () => {
  it('enums e limites são os mesmos', () => {
    expect(EstadoDaAcaoSchema.options).toEqual([...ESTADOS_DA_ACAO]);
    expect(DependenciaDaAcaoSchema.options).toEqual([...DEPENDENCIAS_DA_ACAO]);
    expect(CampoAlteravelDaAcaoSchema.options).toEqual([...CAMPOS_ALTERAVEIS_DA_ACAO]);
    expect(TAMANHOS_DO_CONTRATO).toEqual(TAMANHOS_MAXIMOS_DA_ACAO);
  });
});

describe('POST /fichas/:id/acoes', () => {
  it('cria a ação e a devolve na ficha e na linha do tempo, com os opcionais nulos', async () => {
    const { criar, ficha } = await montar();
    const r = await criar();
    expect(r.statusCode).toBe(201);
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.acoes).toEqual([
      {
        id: expect.any(String) as string,
        ...NOVA,
        responsavelId: 'tecnico-exemplo',
        dependeDe: 'instituicao',
        estado: 'a-iniciar',
        acompanharEm: null,
        orgao: null,
        protocolo: null,
        dataDoProtocolo: null,
        conclusao: null,
        criadaEm: '2026-11-29T12:00:00.000Z',
        atualizadaEm: '2026-11-29T12:00:00.000Z',
      },
    ]);
    expect(corpo.eventos.at(-1)).toMatchObject({
      tipo: 'acao-criada',
      autor: 'tecnico-exemplo',
      itemId: 'car',
    });
    expect((await ficha()).acoes).toEqual(corpo.acoes);
  });

  it('aceita órgão, protocolo e datas', async () => {
    const { criar } = await montar();
    const extras = {
      dependeDe: 'familia',
      acompanharEm: '2026-12-10',
      orgao: 'Órgão fictício',
      protocolo: '12345678900',
      dataDoProtocolo: '2026-11-27',
    };
    const r = await criar(extras);
    expect(FichaDetalheSchema.parse(r.json()).acoes?.[0]).toMatchObject(extras);
  });

  it('CPF digitado nos campos de texto não volta pela API', async () => {
    const { criar } = await montar();
    const r = await criar({
      descricao: 'CPF 529.982.247-25',
      proximoPasso: 'Ver 52998224725',
      orgao: '52998224725',
      protocolo: '529.982.247-25',
    });
    expect(r.statusCode).toBe(201);
    expect(r.body).not.toContain('52998224725');
    expect(r.body).not.toContain('529.982.247-25');
  });

  it.each([
    [{ itemId: 'nao-existe' }, 404, 'ITEM_NAO_ENCONTRADO'],
    [{ itemId: 'cpf' }, 422, 'ITEM_SEM_PENDENCIA'],
    [{ descricao: '  ' }, 422, 'DESCRICAO_OBRIGATORIA'],
    [{ proximoPasso: '' }, 422, 'PROXIMO_PASSO_OBRIGATORIO'],
    [{ descricao: undefined }, 422, 'ENTRADA_INVALIDA'],
    [{ descricao: 'a'.repeat(501) }, 422, 'ENTRADA_INVALIDA'],
    [{ acompanharEm: '2026-02-30' }, 422, 'ENTRADA_INVALIDA'],
    [{ dependeDe: 'ninguem' }, 422, 'ENTRADA_INVALIDA'],
  ])('%o → %i %s', async (extra, status, codigo) => {
    const { criar, ficha } = await montar();
    expect(recusa(await criar(extra))).toEqual([status, codigo]);
    expect((await ficha()).acoes).toEqual([]);
  });

  it('responsável colega: só o administrador, e só da própria instituição', async () => {
    const { criar } = await montar();
    expect(recusa(await criar({ responsavelId: 'admin-exemplo' }))).toEqual([403, 'ACESSO_NEGADO']);
    expect(recusa(await criar({ responsavelId: 'tecnico-exemplo-2' }, 'gestora'))).toEqual([
      422,
      'INTERMEDIARIO_INVALIDO',
    ]);
    expect((await criar({ responsavelId: 'tecnico-exemplo' }, 'gestora')).statusCode).toBe(201);
  });

  it('ficha de outra instituição responde 404 em todas as rotas de ações', async () => {
    const { pedir, criar, comAcao } = await montar();
    const { alterar, mudarEstado } = await comAcao();
    const respostas = [
      await criar({}, 'empaer'),
      await alterar({ proximoPasso: 'x' }, 'empaer'),
      await mudarEstado({ estado: 'em-andamento' }, 'empaer'),
      await pedir({ url: '/fichas/demo-1/acoes/andamento' }, 'empaer'),
    ];
    for (const r of respostas) expect(recusa(r)).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
  });

  it('ficha da fila geral só recebe ação depois de assumida', async () => {
    const { pedir, criar } = await montar();
    expect(recusa(await criar({}, 'tecnica', 'demo-3'))).toEqual([422, 'ACOES_EXIGEM_INSTITUICAO']);
    await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    expect((await criar({}, 'tecnica', 'demo-3')).statusCode).toBe(201);
    expect(recusa(await pedir({ url: '/fichas/demo-3' }, 'empaer'))).toEqual([
      404,
      'FICHA_NAO_ENCONTRADA',
    ]);
  });

  it('sem sessão: 401', async () => {
    const { app } = await montar();
    const r = await app.inject({ method: 'POST', url: '/fichas/demo-1/acoes', payload: NOVA });
    expect(recusa(r)).toEqual([401, 'SESSAO_INVALIDA']);
  });
});

describe('PUT /fichas/:id/acoes/:acaoId', () => {
  it('altera, apaga opcional com null e registra de → para', async () => {
    const { comAcao } = await montar();
    const { alterar, id } = await comAcao({ orgao: 'Órgão fictício' });
    const r = await alterar({ proximoPasso: 'Protocolar', orgao: null, protocolo: 'P-1' });
    expect(r.statusCode).toBe(200);
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.acoes?.[0]).toMatchObject({
      proximoPasso: 'Protocolar',
      orgao: null,
      protocolo: 'P-1',
    });
    expect(corpo.eventos.at(-1)).toMatchObject({
      tipo: 'acao-alterada',
      acaoId: id,
      alteracoes: [
        { campo: 'proximoPasso', de: 'Reunir documentos', para: 'Protocolar' },
        { campo: 'orgao', de: 'Órgão fictício', para: null },
        { campo: 'protocolo', de: null, para: 'P-1' },
      ],
    });
  });

  it('ação inexistente: 404; trocar para colega sem ser administrador: 403', async () => {
    const { pedir, comAcao } = await montar();
    const { alterar } = await comAcao();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/acoes/nao-existe',
      payload: { proximoPasso: 'x' },
    });
    expect(recusa(r)).toEqual([404, 'ACAO_NAO_ENCONTRADA']);
    expect(recusa(await alterar({ responsavelId: 'admin-exemplo' }))).toEqual([
      403,
      'ACESSO_NEGADO',
    ]);
    expect((await alterar({ responsavelId: 'admin-exemplo' }, 'gestora')).statusCode).toBe(200);
  });
});

describe('PUT /fichas/:id/acoes/:acaoId/estado', () => {
  it('registra as transições e mostra de quem depende', async () => {
    const { comAcao } = await montar();
    const { mudarEstado, alterar } = await comAcao({ dependeDe: 'familia' });
    const r = await mudarEstado({ estado: 'aguardando-orgao' });
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.acoes?.[0]).toMatchObject({ estado: 'aguardando-orgao', dependeDe: 'orgao' });
    expect(corpo.eventos.at(-1)).toMatchObject({
      tipo: 'estado-da-acao-alterado',
      de: 'a-iniciar',
      para: 'aguardando-orgao',
      autor: 'tecnico-exemplo',
    });
    expect(recusa(await alterar({ dependeDe: 'familia' }))).toEqual([
      422,
      'DEPENDENCIA_INCOMPATIVEL',
    ]);
    expect(recusa(await mudarEstado({ estado: 'a-iniciar' }))).toEqual([422, 'TRANSICAO_INVALIDA']);
    expect(recusa(await mudarEstado({ estado: 'cancelada' }))).toEqual([422, 'ENTRADA_INVALIDA']);
  });

  it('concluir exige justificativa, não mexe no documento nem avisa a família; reabre', async () => {
    const { comAcao, ficha, mensageiro } = await montar();
    const { mudarEstado, alterar } = await comAcao();
    const antes = await ficha();
    expect(recusa(await mudarEstado({ estado: 'concluida' }))).toEqual([
      422,
      'JUSTIFICATIVA_OBRIGATORIA',
    ]);

    const r = await mudarEstado({ estado: 'concluida', justificativa: 'Resposta recebida' });
    const concluida = FichaDetalheSchema.parse(r.json());
    expect(concluida.acoes?.[0]).toMatchObject({
      estado: 'concluida',
      conclusao: {
        justificativa: 'Resposta recebida',
        por: 'tecnico-exemplo',
        em: '2026-11-29T12:00:00.000Z',
      },
    });
    expect(concluida.checklist).toEqual(antes.checklist);
    expect(concluida.progresso).toBe(antes.progresso);
    expect(concluida.proximoPasso).toEqual(antes.proximoPasso);
    expect(concluida.etapa).toBe(antes.etapa);
    expect(mensageiro.enviadas).toEqual([]);
    expect(recusa(await alterar({ proximoPasso: 'x' }))).toEqual([422, 'ACAO_CONCLUIDA']);

    const reaberta = FichaDetalheSchema.parse(
      (await mudarEstado({ estado: 'em-andamento' }, 'gestora')).json(),
    );
    expect(reaberta.acoes?.[0]).toMatchObject({ estado: 'em-andamento', conclusao: null });
    expect(
      reaberta.eventos.flatMap((e) =>
        e.tipo === 'estado-da-acao-alterado' ? [[e.de, e.para, e.autor, e.justificativa]] : [],
      ),
    ).toEqual([
      ['a-iniciar', 'concluida', 'tecnico-exemplo', 'Resposta recebida'],
      ['concluida', 'em-andamento', 'admin-exemplo', undefined],
    ]);
  });

  it('as escritas entram na trilha de acesso', async () => {
    const { pedir, comAcao } = await montar();
    const { mudarEstado } = await comAcao();
    await mudarEstado({ estado: 'em-andamento' });
    const r = await pedir({ url: '/fichas/demo-1/acessos' }, 'gestora');
    // A última é a própria consulta da trilha.
    expect(AcessosDaFichaSchema.parse(r.json()).itens.map((a) => a.acao)).toEqual([
      'alterou',
      'alterou',
      'visualizou',
    ]);
  });
});

describe('GET /fichas/:id/acoes/andamento', () => {
  it('resume as ações abertas sem texto livre, órgão, protocolo ou pessoas', async () => {
    const { pedir, comAcao } = await montar();
    const { id } = await comAcao({
      orgao: 'Órgão fictício',
      protocolo: 'P-1',
      acompanharEm: '2026-12-10',
    });
    const r = await pedir({ url: '/fichas/demo-1/acoes/andamento' });
    expect(r.statusCode).toBe(200);
    AndamentoDasAcoesSchema.parse(r.json());
    // O corpo inteiro: nada além do resumo sai.
    expect(r.json()).toEqual({
      abertas: 1,
      concluidas: 0,
      acoes: [
        {
          id,
          itemId: 'car',
          estado: 'a-iniciar',
          dependeDe: 'instituicao',
          acompanharEm: '2026-12-10',
          atualizadaEm: '2026-11-29T12:00:00.000Z',
        },
      ],
    });
  });

  it('ficha sem ações responde zerado', async () => {
    const { pedir } = await montar();
    const r = await pedir({ url: '/fichas/demo-3/acoes/andamento' });
    expect(AndamentoDasAcoesSchema.parse(r.json())).toEqual({
      abertas: 0,
      concluidas: 0,
      acoes: [],
    });
  });
});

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
  CampoAlteravelDoImpedimentoSchema,
  ErroSchema,
  EstadoDoImpedimentoSchema,
  FichaDetalheSchema,
  OrigemDoImpedimentoSchema,
  ResumoDeImpedimentosSchema,
  SessaoSchema,
  TAMANHOS_MAXIMOS_DO_IMPEDIMENTO as TAMANHOS_DO_CONTRATO,
  TipoDeImpedimentoSchema,
} from '@produdoc/contratos';
import {
  CAMPOS_ALTERAVEIS_DO_IMPEDIMENTO,
  ESTADOS_DO_IMPEDIMENTO,
  ORIGENS_DO_IMPEDIMENTO,
  TAMANHOS_MAXIMOS_DO_IMPEDIMENTO,
  TIPOS_DE_IMPEDIMENTO,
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

/** Dados fictícios: `demo-1` é da cooperativa, `demo-2` é da Empaer e `demo-3` é lead da fila geral. */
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
  const registrar = (extra: object = {}, quem: Quem = 'tecnica', id = 'demo-1') =>
    pedir(
      { method: 'POST', url: `/fichas/${id}/impedimentos`, payload: { ...NOVO, ...extra } },
      quem,
    );
  /** Registra e devolve o id e atalhos para o impedimento. */
  const comImpedimento = async (extra: object = {}) => {
    const r = await registrar(extra);
    const id = FichaDetalheSchema.parse(r.json()).impedimentos![0]!.id;
    const url = `/fichas/demo-1/impedimentos/${id}`;
    const alterar = (payload: object, quem: Quem = 'tecnica') =>
      pedir({ method: 'PUT', url, payload }, quem);
    const mudarEstado = (payload: object, quem: Quem = 'tecnica') =>
      pedir({ method: 'PUT', url: `${url}/estado`, payload }, quem);
    return { id, alterar, mudarEstado };
  };
  return { app, pedir, ficha, registrar, comImpedimento };
};

const NOVO = {
  tipo: 'garantia-a-avaliar',
  origem: 'consultor',
  proximoPasso: 'Perguntar à instituição quais garantias ela analisa',
};

const recusa = (r: { statusCode: number; json: () => unknown }) => [
  r.statusCode,
  ErroSchema.parse(r.json()).codigo,
];

describe('contrato × domínio dos impedimentos', () => {
  it('enums e limites são os mesmos', () => {
    expect(TipoDeImpedimentoSchema.options).toEqual([...TIPOS_DE_IMPEDIMENTO]);
    expect(OrigemDoImpedimentoSchema.options).toEqual([...ORIGENS_DO_IMPEDIMENTO]);
    expect(EstadoDoImpedimentoSchema.options).toEqual([...ESTADOS_DO_IMPEDIMENTO]);
    expect(CampoAlteravelDoImpedimentoSchema.options).toEqual([
      ...CAMPOS_ALTERAVEIS_DO_IMPEDIMENTO,
    ]);
    expect(TAMANHOS_DO_CONTRATO).toEqual(TAMANHOS_MAXIMOS_DO_IMPEDIMENTO);
  });
});

describe('POST /fichas/:id/impedimentos', () => {
  it('registra e devolve na ficha, no resumo e na linha do tempo', async () => {
    const { registrar, ficha } = await montar();
    const r = await registrar({ justificativa: 'Produtor não soube dizer' });
    expect(r.statusCode).toBe(201);
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.impedimentos).toEqual([
      {
        id: expect.any(String) as string,
        ...NOVO,
        estado: 'a-avaliar',
        justificativa: 'Produtor não soube dizer',
        responsavelId: 'tecnico-exemplo',
        criadoPor: 'tecnico-exemplo',
        criadoEm: '2026-11-29T12:00:00.000Z',
        atualizadoEm: '2026-11-29T12:00:00.000Z',
        fechamento: null,
      },
    ]);
    expect(corpo.resumoDeImpedimentos).toMatchObject({ abertos: 1, atendimentoImpedido: false });
    expect(corpo.eventos.at(-1)).toMatchObject({
      tipo: 'impedimento-registrado',
      autor: 'tecnico-exemplo',
      impedimento: 'garantia-a-avaliar',
      origem: 'consultor',
    });
    expect((await ficha()).impedimentos).toEqual(corpo.impedimentos);
  });

  it('CPF digitado nos textos não volta pela API', async () => {
    const { registrar } = await montar();
    const r = await registrar({
      justificativa: 'CPF 529.982.247-25 do avalista',
      proximoPasso: 'Ver 52998224725',
    });
    expect(r.statusCode).toBe(201);
    expect(r.body).not.toContain('52998224725');
    expect(r.body).not.toContain('529.982.247-25');
  });

  it.each([
    [{ tipo: 'sem-garantia' }, 422, 'ENTRADA_INVALIDA'],
    [{ origem: 'ia' }, 422, 'ENTRADA_INVALIDA'],
    [{ tipo: 'outro' }, 422, 'JUSTIFICATIVA_OBRIGATORIA'],
    [{ proximoPasso: '  ' }, 422, 'PROXIMO_PASSO_OBRIGATORIO'],
    [{ proximoPasso: undefined }, 422, 'ENTRADA_INVALIDA'],
    [{ justificativa: 'a'.repeat(1001) }, 422, 'ENTRADA_INVALIDA'],
    [{ tipo: 'garantia-insuficiente-ou-recusada' }, 422, 'ORIGEM_INCOMPATIVEL'],
    [
      { tipo: 'valor-disponivel-insuficiente', origem: 'relato-do-produtor', estado: 'ativo' },
      422,
      'ORIGEM_INCOMPATIVEL',
    ],
  ])('%o → %i %s', async (extra, status, codigo) => {
    const { registrar, ficha } = await montar();
    expect(recusa(await registrar(extra))).toEqual([status, codigo]);
    expect((await ficha()).impedimentos).toEqual([]);
  });

  it('responsável colega: só o administrador, e só da própria instituição', async () => {
    const { registrar } = await montar();
    expect(recusa(await registrar({ responsavelId: 'admin-exemplo' }))).toEqual([
      403,
      'ACESSO_NEGADO',
    ]);
    expect(recusa(await registrar({ responsavelId: 'tecnico-exemplo-2' }, 'gestora'))).toEqual([
      422,
      'INTERMEDIARIO_INVALIDO',
    ]);
    expect((await registrar({ responsavelId: 'tecnico-exemplo' }, 'gestora')).statusCode).toBe(201);
  });

  it('ficha de outra instituição responde 404 em todas as rotas de impedimentos', async () => {
    const { pedir, registrar, comImpedimento } = await montar();
    const { alterar, mudarEstado } = await comImpedimento();
    const respostas = [
      await registrar({}, 'empaer'),
      await alterar({ proximoPasso: 'x' }, 'empaer'),
      await mudarEstado({ estado: 'ativo', origem: 'consultor' }, 'empaer'),
      await pedir({ url: '/fichas/demo-1/impedimentos/resumo' }, 'empaer'),
    ];
    for (const r of respostas) expect(recusa(r)).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
  });

  it('ficha da fila geral só recebe impedimento depois de assumida', async () => {
    const { pedir, registrar } = await montar();
    expect(recusa(await registrar({}, 'tecnica', 'demo-3'))).toEqual([
      422,
      'ACOES_EXIGEM_INSTITUICAO',
    ]);
    await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    expect((await registrar({}, 'tecnica', 'demo-3')).statusCode).toBe(201);
    expect(recusa(await pedir({ url: '/fichas/demo-3' }, 'empaer'))).toEqual([
      404,
      'FICHA_NAO_ENCONTRADA',
    ]);
  });

  it('lead que está com outro colega: 403 para quem não é o dono nem administrador', async () => {
    const { pedir, registrar } = await montar();
    const atribuicao = await pedir(
      {
        method: 'POST',
        url: '/leads/demo-3/atribuicao',
        payload: { intermediarioId: 'admin-exemplo' },
      },
      'gestora',
    );
    expect(atribuicao.statusCode).toBe(200);
    expect(recusa(await registrar({}, 'tecnica', 'demo-3'))).toEqual([403, 'ACESSO_NEGADO']);
    const criado = FichaDetalheSchema.parse((await registrar({}, 'gestora', 'demo-3')).json());
    const r = await pedir({
      method: 'PUT',
      url: `/fichas/demo-3/impedimentos/${criado.impedimentos![0]!.id}/estado`,
      payload: { estado: 'ativo', origem: 'consultor' },
    });
    expect(recusa(r)).toEqual([403, 'ACESSO_NEGADO']);
  });

  it('sem sessão: 401', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/fichas/demo-1/impedimentos',
      payload: NOVO,
    });
    expect(recusa(r)).toEqual([401, 'SESSAO_INVALIDA']);
  });
});

describe('PUT /fichas/:id/impedimentos/:impedimentoId', () => {
  it('muda o próximo passo e o responsável (administrador) e registra de → para', async () => {
    const { comImpedimento } = await montar();
    const { alterar, id } = await comImpedimento();
    const r = await alterar({ proximoPasso: 'Aguardar a agência' });
    expect(r.statusCode).toBe(200);
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.impedimentos?.[0]).toMatchObject({ proximoPasso: 'Aguardar a agência' });
    expect(corpo.eventos.at(-1)).toMatchObject({
      tipo: 'impedimento-alterado',
      impedimentoId: id,
      alteracoes: [
        {
          campo: 'proximoPasso',
          de: NOVO.proximoPasso,
          para: 'Aguardar a agência',
        },
      ],
    });
    const adm = await alterar({ responsavelId: 'tecnico-exemplo-2' }, 'gestora');
    expect(recusa(adm)).toEqual([422, 'INTERMEDIARIO_INVALIDO']);
  });

  it('impedimento inexistente: 404; trocar para colega sem ser administrador: 403; fechado: 422', async () => {
    const { pedir, comImpedimento } = await montar();
    const { alterar, mudarEstado } = await comImpedimento();
    const inexistente = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/impedimentos/nao-existe',
      payload: { proximoPasso: 'x' },
    });
    expect(recusa(inexistente)).toEqual([404, 'IMPEDIMENTO_NAO_ENCONTRADO']);
    expect(recusa(await alterar({ responsavelId: 'admin-exemplo' }))).toEqual([
      403,
      'ACESSO_NEGADO',
    ]);
    await mudarEstado({ estado: 'descartado', origem: 'consultor', justificativa: 'Engano' });
    expect(recusa(await alterar({ proximoPasso: 'x' }))).toEqual([422, 'IMPEDIMENTO_FECHADO']);
  });

  it('o corpo não aceita mudar a justificativa registrada', async () => {
    const { comImpedimento, ficha } = await montar();
    const { alterar } = await comImpedimento({ justificativa: 'Relato original' });
    await alterar({ justificativa: 'Reescrita', proximoPasso: 'Outro passo' });
    expect((await ficha()).impedimentos?.[0]?.justificativa).toBe('Relato original');
  });
});

describe('PUT /fichas/:id/impedimentos/:impedimentoId/estado', () => {
  it('cenário F: resolve após o retorno e mantém a avaliação anterior na ficha e no histórico', async () => {
    const { registrar, pedir, ficha } = await montar();
    const criado = FichaDetalheSchema.parse(
      (
        await registrar({
          tipo: 'garantia-insuficiente-ou-recusada',
          origem: 'retorno-da-instituicao',
          justificativa: 'Agência informou que a garantia não basta',
        })
      ).json(),
    );
    const id = criado.impedimentos![0]!.id;
    expect(criado.impedimentos![0]!.estado).toBe('ativo');
    const r = await pedir({
      method: 'PUT',
      url: `/fichas/demo-1/impedimentos/${id}/estado`,
      payload: {
        estado: 'resolvido',
        origem: 'retorno-da-instituicao',
        justificativa: 'Nova avaliação registrada',
      },
    });
    expect(r.statusCode).toBe(200);
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.impedimentos?.[0]).toMatchObject({
      estado: 'resolvido',
      justificativa: 'Agência informou que a garantia não basta',
      fechamento: {
        estado: 'resolvido',
        origem: 'retorno-da-instituicao',
        justificativa: 'Nova avaliação registrada',
        por: 'tecnico-exemplo',
      },
    });
    const dosImpedimentos = corpo.eventos.filter((e) => 'impedimentoId' in e);
    expect(dosImpedimentos).toMatchObject([
      {
        tipo: 'impedimento-registrado',
        justificativa: 'Agência informou que a garantia não basta',
      },
      { tipo: 'estado-do-impedimento-alterado', de: 'ativo', para: 'resolvido' },
    ]);
    expect((await ficha()).impedimentos).toEqual(corpo.impedimentos);
  });

  it('cenário D: retorno da instituição impede o atendimento sem tornar nenhum documento irregular', async () => {
    const { registrar, ficha } = await montar();
    const antes = await ficha();
    const r = await registrar({
      tipo: 'garantia-insuficiente-ou-recusada',
      origem: 'retorno-da-instituicao',
      justificativa: 'Agência informou que a garantia apresentada não foi aceita',
    });
    const corpo = FichaDetalheSchema.parse(r.json());
    expect(corpo.resumoDeImpedimentos?.atendimentoImpedido).toBe(true);
    expect(corpo.checklist.itens.map((i) => [i.id, i.situacao])).toEqual(
      antes.checklist.itens.map((i) => [i.id, i.situacao]),
    );
    expect(corpo.checklist.prontidao).toEqual(antes.checklist.prontidao);
    expect(corpo.etapa).toBe(antes.etapa);
    expect(corpo.progresso).toBe(antes.progresso);
  });

  it.each([
    [{ estado: 'resolvido', origem: 'consultor' }, 422, 'JUSTIFICATIVA_OBRIGATORIA'],
    [{ estado: 'aceito', origem: 'consultor' }, 422, 'ENTRADA_INVALIDA'],
    [{ estado: 'ativo' }, 422, 'ENTRADA_INVALIDA'],
    [{ estado: 'a-avaliar', origem: 'consultor' }, 422, 'TRANSICAO_INVALIDA'],
  ])('%o → %i %s', async (payload, status, codigo) => {
    const { comImpedimento, ficha } = await montar();
    const { mudarEstado } = await comImpedimento();
    expect(recusa(await mudarEstado(payload))).toEqual([status, codigo]);
    expect((await ficha()).impedimentos?.[0]?.estado).toBe('a-avaliar');
  });
});

describe('recusas em /estado', () => {
  it('ORIGEM_INCOMPATIVEL: reabrir garantia insuficiente por consultor; resolver aceita qualquer origem', async () => {
    const { registrar, pedir, ficha } = await montar();
    const criado = FichaDetalheSchema.parse(
      (
        await registrar({
          tipo: 'garantia-insuficiente-ou-recusada',
          origem: 'retorno-da-instituicao',
        })
      ).json(),
    );
    const url = `/fichas/demo-1/impedimentos/${criado.impedimentos![0]!.id}/estado`;
    const mudar = (payload: object) => pedir({ method: 'PUT', url, payload });
    const resolvido = await mudar({
      estado: 'resolvido',
      origem: 'consultor',
      justificativa: 'Produtor trocou a garantia',
    });
    expect(resolvido.statusCode).toBe(200);
    expect(recusa(await mudar({ estado: 'ativo', origem: 'consultor' }))).toEqual([
      422,
      'ORIGEM_INCOMPATIVEL',
    ]);
    expect((await ficha()).impedimentos?.[0]?.estado).toBe('resolvido');
    expect((await mudar({ estado: 'ativo', origem: 'retorno-da-instituicao' })).statusCode).toBe(
      200,
    );
  });

  it('IMPEDIMENTO_NAO_ENCONTRADO: 404', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/impedimentos/nao-existe/estado',
      payload: { estado: 'ativo', origem: 'consultor' },
    });
    expect(recusa(r)).toEqual([404, 'IMPEDIMENTO_NAO_ENCONTRADO']);
  });
});

describe('GET /fichas/:id/impedimentos/resumo', () => {
  it('mostra prontidão documental e impedimentos lado a lado, sem texto livre nem pessoas', async () => {
    const { pedir, comImpedimento } = await montar();
    const { mudarEstado } = await comImpedimento({ justificativa: 'Texto livre do relato' });
    await mudarEstado({ estado: 'ativo', origem: 'retorno-da-instituicao' });
    const r = await pedir({ url: '/fichas/demo-1/impedimentos/resumo' });
    expect(r.statusCode).toBe(200);
    const resumo = ResumoDeImpedimentosSchema.parse(r.json());
    expect(resumo).toMatchObject({
      prontidaoDocumental: 'com-a-familia',
      atendimentoImpedido: true,
      abertos: 1,
      fechados: 0,
    });
    expect(r.body).not.toContain('Texto livre do relato');
    expect(r.body).not.toContain('tecnico-exemplo');
  });

  it('independência: documentação completa não zera o impedimento e o impedimento não rebaixa a documentação', async () => {
    const { pedir, comImpedimento, ficha } = await montar();
    const { mudarEstado } = await comImpedimento();
    await mudarEstado({ estado: 'ativo', origem: 'retorno-da-instituicao' });
    for (const item of (await ficha()).checklist.itens) {
      await pedir({
        method: 'PUT',
        url: `/fichas/demo-1/documentos/${item.id}`,
        payload: { situacao: 'conferido' },
      });
    }
    const resumo = ResumoDeImpedimentosSchema.parse(
      (await pedir({ url: '/fichas/demo-1/impedimentos/resumo' })).json(),
    );
    expect(resumo).toMatchObject({
      prontidaoDocumental: 'concluido',
      atendimentoImpedido: true,
    });
    expect((await ficha()).checklist.prontidao?.pronta).toBe(true);
  });

  it('ficha de outra instituição: o resumo responde 404', async () => {
    const { pedir } = await montar();
    const r = await pedir({ url: '/fichas/demo-2/impedimentos/resumo' });
    expect(recusa(r)).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
  });
});

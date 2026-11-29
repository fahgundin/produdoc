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
  ErroSchema,
  FichaDetalheSchema,
  ListaDeColegasSchema,
  ListaDeLeadsSchema,
  SessaoSchema,
} from '@produdoc/contratos';
import type { InjectOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { configDosLeads, montarApp } from '../src/composicao';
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

/** Dados fictícios carregados em 28/11; o relógio da API marca `hoje`. `demo-3` é lead sem dono. */
const montar = async (hoje = '2026-11-28T12:00:00Z', diasSemResponsavel?: number) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const requisitos = new RepositorioDeRequisitosEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const carga = new Date('2026-11-28T12:00:00Z');
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(carga)).executar();
  await carregarDadosFicticios(repositorio, requisitos, carga);
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app } = montarApp({
    repositorio,
    requisitos,
    usuarios,
    cifrador,
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    mensageiro: new MensageiroEspiao(),
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(new Date(hoje)),
    log: false,
    ...(diasSemResponsavel ? { leads: { diasSemResponsavel, avisos: [] } } : {}),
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
    return app.inject({
      ...opcoes,
      headers: { authorization: `Bearer ${tokens.get(quem)!}` },
    });
  };
  const leads = async (quem: Quem = 'tecnica') =>
    ListaDeLeadsSchema.parse((await pedir({ url: '/leads' }, quem)).json());
  return { app, pedir, leads };
};

const codigo = (r: { json: () => unknown }) => ErroSchema.parse(r.json()).codigo;

describe('GET /leads', () => {
  it('traz o lead com primeiro contato, município e o resumo do que foi coletado', async () => {
    const { leads } = await montar();
    const { itens, diasParaAlerta } = await leads();
    expect(diasParaAlerta).toBe(3);
    expect(itens).toEqual([
      {
        id: 'demo-3',
        nomeResponsavel: 'Ana Teste Pereira',
        municipio: 'São Félix do Araguaia',
        uf: 'MT',
        primeiroContatoEm: '2026-11-28T12:00:00.000Z',
        leadDesde: '2026-11-28T12:00:00.000Z',
        instituicaoId: null,
        intermediarioId: null,
        coletado: {
          cpfInformado: false,
          campos: ['comunidade', 'tipoDePosse'],
          documentosRecebidos: 1,
          documentosExigidos: 7,
        },
        indicadorDeValidacao: null,
        pontosDeAtencao: [],
        semResponsavelAlemDoPrazo: false,
      },
    ]);
  });

  it('marca o lead parado além do prazo configurado', async () => {
    const padrao = await montar('2026-12-02T12:00:00Z');
    expect((await padrao.leads()).itens[0]?.semResponsavelAlemDoPrazo).toBe(true);
    const folgado = await montar('2026-12-02T12:00:00Z', 10);
    expect(await folgado.leads()).toMatchObject({
      diasParaAlerta: 10,
      itens: [{ semResponsavelAlemDoPrazo: false }],
    });
  });

  it('exige sessão', async () => {
    const { app } = await montar();
    const r = await app.inject({ url: '/leads' });
    expect(r.statusCode).toBe(401);
    expect(codigo(r)).toBe('SESSAO_INVALIDA');
  });
});

describe('POST /leads/{id}/assumir', () => {
  it('assume o lead, que sai da caixa e vai para conferência', async () => {
    const { pedir, leads } = await montar();
    const r = await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    expect(r.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(r.json())).toMatchObject({
      etapa: 'em-conferencia',
      instituicaoId: 'cooperativa-exemplo',
      intermediarioId: 'tecnico-exemplo',
    });
    expect((await leads()).itens).toEqual([]);
  });

  it('repetido → 409 LEAD_INDISPONIVEL; outra instituição → 404', async () => {
    const { pedir } = await montar();
    await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    const repetido = await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    expect(repetido.statusCode).toBe(409);
    expect(codigo(repetido)).toBe('LEAD_INDISPONIVEL');
    const deFora = await pedir({ method: 'POST', url: '/leads/demo-3/assumir' }, 'empaer');
    expect(deFora.statusCode).toBe(404);
  });

  it('lead distribuído a um colega: a técnica recebe 403', async () => {
    const { pedir } = await montar();
    await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-3/atribuicao',
        payload: { intermediarioId: 'admin-exemplo' },
      },
      'gestora',
    );
    const r = await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    expect(r.statusCode).toBe(403);
    expect(codigo(r)).toBe('ACESSO_NEGADO');
  });
});

describe('POST /leads/{id}/descartar', () => {
  it('encerra o lead com o motivo na linha do tempo', async () => {
    const { pedir, leads } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/leads/demo-3/descartar',
      payload: { motivo: 'Contato repetido' },
    });
    expect(r.statusCode).toBe(200);
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.etapa).toBe('encerrado');
    expect(ficha.eventos.at(-1)).toMatchObject({
      tipo: 'etapa-alterada',
      autor: 'tecnico-exemplo',
      observacao: 'Contato repetido',
    });
    expect((await leads()).itens).toEqual([]);
  });

  it.each([
    [{ motivo: '  ' }, 'MOTIVO_OBRIGATORIO'],
    [{}, 'ENTRADA_INVALIDA'],
  ])('%o → 422 %s e o lead continua na caixa', async (payload, esperado) => {
    const { pedir, leads } = await montar();
    const r = await pedir({ method: 'POST', url: '/leads/demo-3/descartar', payload });
    expect(r.statusCode).toBe(422);
    expect(codigo(r)).toBe(esperado);
    expect((await leads()).itens).toHaveLength(1);
  });

  it('ficha que não é lead → 409', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/leads/demo-1/descartar',
      payload: { motivo: 'x' },
    });
    expect(r.statusCode).toBe(409);
  });
});

describe('GET /colegas', () => {
  it('traz id e nome das pessoas da própria instituição, sem e-mail nem senha', async () => {
    const { pedir } = await montar();
    const corpo: unknown = (await pedir({ url: '/colegas' })).json();
    expect(ListaDeColegasSchema.parse(corpo)).toEqual(corpo);
    expect(corpo).toEqual({
      itens: [
        { id: 'admin-exemplo', nome: 'Gestora da Cooperativa (demo)' },
        { id: 'tecnico-exemplo', nome: 'Técnica da Cooperativa (demo)' },
      ],
    });
  });
});

describe('configDosLeads', () => {
  it('usa 3 dias por padrão e aceita outro inteiro positivo', () => {
    expect(configDosLeads({})).toEqual({ diasSemResponsavel: 3, avisos: [] });
    expect(configDosLeads({ LEADS_DIAS_SEM_RESPONSAVEL: '7' }).diasSemResponsavel).toBe(7);
  });

  it.each(['0', '-1', '1.5', 'muitos'])('recusa "%s" com aviso e usa o padrão', (valor) => {
    const config = configDosLeads({ LEADS_DIAS_SEM_RESPONSAVEL: valor });
    expect(config.diasSemResponsavel).toBe(3);
    expect(config.avisos).toHaveLength(1);
  });
});

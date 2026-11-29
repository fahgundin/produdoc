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
  AlcanceDaVerificacaoAmbientalSchema,
  AvaliacaoAmbientalSchema,
  AvaliacoesAmbientaisSchema,
  ErroSchema,
  EscopoDaVerificacaoAmbientalSchema,
  FichaDetalheSchema,
  MAXIMO_DE_EVIDENCIAS as MAXIMO_DO_CONTRATO,
  OrigemDaVerificacaoAmbientalSchema,
  ResultadoDaVerificacaoAmbientalSchema,
  ResumoDasAvaliacoesAmbientaisSchema,
  SessaoSchema,
  SituacaoDaFonteAmbientalSchema,
  TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL as TAMANHOS_DO_CONTRATO,
} from '@produdoc/contratos';
import {
  ALCANCES_DA_VERIFICACAO_AMBIENTAL,
  ESCOPOS_DA_VERIFICACAO_AMBIENTAL,
  MAXIMO_DE_EVIDENCIAS,
  ORIGENS_DA_VERIFICACAO_AMBIENTAL,
  RESULTADOS_DA_VERIFICACAO_AMBIENTAL,
  SITUACOES_DA_FONTE_AMBIENTAL,
  TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL,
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
  const agora = new Date('2026-11-28T12:00:00Z');
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(agora)).executar();
  await carregarDadosFicticios(repositorio, requisitos, agora);
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app } = montarApp({
    repositorio,
    requisitos,
    usuarios,
    cifrador,
    mensageiro: new MensageiroEspiao(),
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
  const criar = (descricao = 'Sítio Exemplo, linha 4', quem: Quem = 'tecnica', id = 'demo-1') =>
    pedir(
      {
        method: 'POST',
        url: `/fichas/${id}/avaliacoes-ambientais`,
        payload: { imovel: { descricao } },
      },
      quem,
    );
  /** Cria a avaliação e devolve um atalho para registrar verificações nela. */
  const comAvaliacao = async (descricao?: string) => {
    const a = AvaliacaoAmbientalSchema.parse((await criar(descricao)).json());
    const verificar = (extra: object = {}, quem: Quem = 'tecnica') =>
      pedir(
        {
          method: 'POST',
          url: `/fichas/demo-1/avaliacoes-ambientais/${a.id}/verificacoes`,
          payload: { ...POR_CPF, ...extra },
        },
        quem,
      );
    return { id: a.id, verificar };
  };
  const resumo = async () =>
    ResumoDasAvaliacoesAmbientaisSchema.parse(
      (await pedir({ url: '/fichas/demo-1/avaliacoes-ambientais/resumo' })).json(),
    );
  return { app, pedir, criar, comAvaliacao, resumo };
};

/** Reuso da checagem de embargo (#23): pelo CPF, sem identificar o imóvel. */
const POR_CPF = {
  escopo: 'embargo-ibama',
  origem: 'consulta-automatizada',
  fonte: { nome: 'Base de embargos do Ibama de 2026-11-20', situacao: 'disponivel' },
  consultadoEm: '2026-11-28T10:00:00.000Z',
  alcance: 'cpf-do-titular',
  resultado: 'sem-pendencia-identificada',
  limitacao: 'Consulta feita pelo CPF do titular: não identifica o imóvel',
  evidencias: [{ tipo: 'documento-da-ficha', itemId: 'consulta-embargo' }],
};

const recusa = (r: { statusCode: number; json: () => unknown }) => [
  r.statusCode,
  ErroSchema.parse(r.json()).codigo,
];

describe('contrato × domínio das avaliações ambientais', () => {
  it('enums e limites são os mesmos', () => {
    expect(EscopoDaVerificacaoAmbientalSchema.options).toEqual([
      ...ESCOPOS_DA_VERIFICACAO_AMBIENTAL,
    ]);
    expect(OrigemDaVerificacaoAmbientalSchema.options).toEqual([
      ...ORIGENS_DA_VERIFICACAO_AMBIENTAL,
    ]);
    expect(ResultadoDaVerificacaoAmbientalSchema.options).toEqual([
      ...RESULTADOS_DA_VERIFICACAO_AMBIENTAL,
    ]);
    expect(SituacaoDaFonteAmbientalSchema.options).toEqual([...SITUACOES_DA_FONTE_AMBIENTAL]);
    expect(AlcanceDaVerificacaoAmbientalSchema.options).toEqual([
      ...ALCANCES_DA_VERIFICACAO_AMBIENTAL,
    ]);
    expect(TAMANHOS_DO_CONTRATO).toEqual(TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL);
    expect(MAXIMO_DO_CONTRATO).toBe(MAXIMO_DE_EVIDENCIAS);
  });
});

describe('POST /fichas/:id/avaliacoes-ambientais', () => {
  it('cria a avaliação do imóvel, sem verificações e sem mexer nos documentos', async () => {
    const { criar, pedir } = await montar();
    const antes = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    const r = await criar();
    expect(r.statusCode).toBe(201);
    expect(AvaliacaoAmbientalSchema.parse(r.json())).toMatchObject({
      imovel: { descricao: 'Sítio Exemplo, linha 4', identificador: null },
      registros: [],
      criadoEm: '2026-11-29T12:00:00.000Z',
    });
    const depois = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(depois.checklist).toEqual(antes.checklist);
    expect(depois.etapa).toBe(antes.etapa);
  });

  it('dois imóveis na mesma ficha; o mesmo imóvel duas vezes é recusado', async () => {
    const { criar, pedir } = await montar();
    expect((await criar('Sítio A')).statusCode).toBe(201);
    expect((await criar('Sítio B')).statusCode).toBe(201);
    expect(recusa(await criar('sítio a'))).toEqual([422, 'IMOVEL_JA_AVALIADO']);
    expect(recusa(await criar('  '))).toEqual([422, 'IMOVEL_OBRIGATORIO']);
    const lista = AvaliacoesAmbientaisSchema.parse(
      (await pedir({ url: '/fichas/demo-1/avaliacoes-ambientais' })).json(),
    );
    expect(lista.avaliacoes.map((a) => a.imovel.descricao)).toEqual(['Sítio A', 'Sítio B']);
  });

  it('CPF digitado na descrição e no identificador não volta pela API', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/avaliacoes-ambientais',
      payload: { imovel: { descricao: 'Sítio do 529.982.247-25', identificador: '52998224725' } },
    });
    expect(r.statusCode).toBe(201);
    expect(r.body).not.toContain('529.982');
    expect(r.body).not.toContain('52998224725');
  });

  it('acesso entre instituições: ficha de outra instituição é 404 em todas as rotas', async () => {
    const { pedir, criar } = await montar();
    expect(recusa(await criar('Sítio', 'tecnica', 'demo-2'))).toEqual([
      404,
      'FICHA_NAO_ENCONTRADA',
    ]);
    for (const url of [
      '/fichas/demo-2/avaliacoes-ambientais',
      '/fichas/demo-2/avaliacoes-ambientais/resumo',
    ]) {
      expect(recusa(await pedir({ url }))).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
    }
    const r = await pedir({
      method: 'POST',
      url: '/fichas/demo-2/avaliacoes-ambientais/x/verificacoes',
      payload: POR_CPF,
    });
    expect(recusa(r)).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
  });

  it('a Empaer não vê a avaliação da cooperativa', async () => {
    const { comAvaliacao, pedir } = await montar();
    const { verificar } = await comAvaliacao();
    expect(recusa(await verificar({}, 'empaer'))).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
    expect(
      recusa(await pedir({ url: '/fichas/demo-1/avaliacoes-ambientais/resumo' }, 'empaer')),
    ).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
  });

  it('ficha da fila geral só recebe avaliação depois de assumida', async () => {
    const { pedir, criar } = await montar();
    expect(recusa(await criar('Sítio', 'tecnica', 'demo-3'))).toEqual([
      422,
      'ACOES_EXIGEM_INSTITUICAO',
    ]);
    await pedir({ method: 'POST', url: '/leads/demo-3/assumir' });
    expect((await criar('Sítio', 'tecnica', 'demo-3')).statusCode).toBe(201);
  });

  it('sem sessão: 401', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/fichas/demo-1/avaliacoes-ambientais',
      payload: { imovel: { descricao: 'Sítio' } },
    });
    expect(recusa(r)).toEqual([401, 'SESSAO_INVALIDA']);
  });
});

describe('POST /fichas/:id/avaliacoes-ambientais/:avaliacaoId/verificacoes', () => {
  it('consulta só por CPF: registra com alcance limitado e a limitação aparece no resumo', async () => {
    const { comAvaliacao, resumo } = await montar();
    const { verificar } = await comAvaliacao();
    expect(recusa(await verificar({ limitacao: undefined }))).toEqual([
      422,
      'LIMITACAO_OBRIGATORIA',
    ]);
    const r = await verificar();
    expect(r.statusCode).toBe(201);
    const a = AvaliacaoAmbientalSchema.parse(r.json());
    expect(a.registros).toMatchObject([
      { versao: 1, registradoPor: expect.any(String) as string, alcance: 'cpf-do-titular' },
    ]);
    const [v] = (await resumo()).avaliacoes[0]!.verificacoes;
    expect(v).toMatchObject({
      escopo: 'embargo-ibama',
      precisaNovaVerificacao: false,
      ultimaConclusiva: null,
      atual: {
        resultado: 'sem-pendencia-identificada',
        alcance: 'cpf-do-titular',
        limitacao: 'Consulta feita pelo CPF do titular: não identifica o imóvel',
        evidencias: 1,
      },
    });
  });

  it.each([
    ['evidência ausente', { evidencias: [] }, 'EVIDENCIA_OBRIGATORIA'],
    ['relato do produtor', { origem: 'relato-do-produtor' }, 'RELATO_NAO_CONCLUI'],
    [
      'fonte indisponível',
      { fonte: { nome: 'Ibama', situacao: 'indisponivel' } },
      'FONTE_NAO_PERMITE_CONCLUIR',
    ],
    [
      'fonte desatualizada',
      { fonte: { nome: 'Ibama', situacao: 'desatualizada' } },
      'FONTE_NAO_PERMITE_CONCLUIR',
    ],
    ['data no futuro', { consultadoEm: '2027-01-01T00:00:00.000Z' }, 'DATA_DA_CONSULTA_INVALIDA'],
    [
      'link público como evidência',
      { evidencias: [{ tipo: 'referencia-interna', referencia: 'www.exemplo.org/car.pdf' }] },
      'EVIDENCIA_COM_LINK',
    ],
    [
      'documento que não está na ficha',
      { evidencias: [{ tipo: 'documento-da-ficha', itemId: 'nao-existe' }] },
      'EVIDENCIA_DESCONHECIDA',
    ],
    ['ação de outra ficha', { acaoId: 'acao-x' }, 'ACAO_DESCONHECIDA'],
  ])('"sem pendência" recusado: %s', async (_, extra, codigo) => {
    const { comAvaliacao, resumo } = await montar();
    const { verificar } = await comAvaliacao();
    expect(recusa(await verificar(extra))).toEqual([422, codigo]);
    expect((await resumo()).avaliacoes[0]!.verificacoes).toEqual([]);
  });

  it('data inválida no corpo: 422', async () => {
    const { comAvaliacao } = await montar();
    const { verificar } = await comAvaliacao();
    expect((await verificar({ consultadoEm: 'ontem' })).statusCode).toBe(422);
  });

  it('fonte indisponível: guarda o motivo, pede nova verificação e preserva a última conclusão como histórico', async () => {
    const { comAvaliacao, resumo, pedir } = await montar();
    const { verificar } = await comAvaliacao();
    await verificar();
    const indisponivel = {
      resultado: 'nao-verificado',
      fonte: { nome: 'Base de embargos do Ibama', situacao: 'indisponivel' },
      evidencias: [],
      consultadoEm: '2026-11-29T11:00:00.000Z',
      proximaProvidencia: 'Consultar de novo quando a base for carregada',
    };
    expect(recusa(await verificar(indisponivel))).toEqual([422, 'MOTIVO_OBRIGATORIO']);
    expect(
      (await verificar({ ...indisponivel, motivo: 'Base de embargos não carregada' })).statusCode,
    ).toBe(201);
    const [v] = (await resumo()).avaliacoes[0]!.verificacoes;
    expect(v).toMatchObject({
      versoes: 2,
      precisaNovaVerificacao: true,
      atual: { versao: 2, resultado: 'nao-verificado', motivo: 'Base de embargos não carregada' },
      ultimaConclusiva: {
        versao: 1,
        resultado: 'sem-pendencia-identificada',
        consultadoEm: '2026-11-28T10:00:00.000Z',
        alcance: 'cpf-do-titular',
      },
    });
    const lista = AvaliacoesAmbientaisSchema.parse(
      (await pedir({ url: '/fichas/demo-1/avaliacoes-ambientais' })).json(),
    );
    expect(lista.avaliacoes[0]!.registros.map((r) => r.resultado)).toEqual([
      'sem-pendencia-identificada',
      'nao-verificado',
    ]);
  });

  it('resultado inconclusivo pelo relato do produtor, com próxima providência', async () => {
    const { comAvaliacao, resumo } = await montar();
    const { verificar } = await comAvaliacao();
    const r = await verificar({
      escopo: 'car-apresentado',
      origem: 'relato-do-produtor',
      alcance: 'nao-identificado',
      resultado: 'inconclusivo',
      evidencias: [],
      limitacao: 'O produtor disse ter CAR, sem número nem recibo',
      motivo: 'Sem recibo do CAR',
      proximaProvidencia: 'Pedir o recibo do CAR',
    });
    expect(r.statusCode).toBe(201);
    expect((await resumo()).avaliacoes[0]!.verificacoes[0]).toMatchObject({
      escopo: 'car-apresentado',
      precisaNovaVerificacao: true,
      atual: { origem: 'relato-do-produtor', proximaProvidencia: 'Pedir o recibo do CAR' },
    });
  });

  it('pendência ligada a uma ação de regularização (#57) da ficha', async () => {
    const { comAvaliacao, pedir } = await montar();
    const { verificar } = await comAvaliacao();
    const ficha = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'POST',
          url: '/fichas/demo-1/acoes',
          payload: {
            itemId: 'car',
            descricao: 'Retificar o CAR',
            proximoPasso: 'Agendar com a família',
          },
        })
      ).json(),
    );
    const acaoId = ficha.acoes!.at(-1)!.id;
    const r = await verificar({
      escopo: 'car-apresentado',
      origem: 'avaliacao-do-intermediario',
      alcance: 'imovel',
      limitacao: undefined,
      resultado: 'pendencia-identificada',
      evidencias: [{ tipo: 'documento-da-ficha', itemId: 'car' }],
      acaoId,
      proximaProvidencia: 'Acompanhar a retificação',
    });
    expect(r.statusCode).toBe(201);
    expect(AvaliacaoAmbientalSchema.parse(r.json()).registros[0]!.acaoId).toBe(acaoId);
  });

  it('avaliação inexistente: 404', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/avaliacoes-ambientais/nao-existe/verificacoes',
      payload: POR_CPF,
    });
    expect(recusa(r)).toEqual([404, 'AVALIACAO_AMBIENTAL_NAO_ENCONTRADA']);
  });

  it('independência: conferir documento não muda a avaliação e a avaliação não confere documento', async () => {
    const { comAvaliacao, resumo, pedir } = await montar();
    const { verificar } = await comAvaliacao();
    const documentos = async () =>
      FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json()).checklist.itens.map(
        (i) => [i.id, i.situacao],
      );
    const antes = await documentos();
    await verificar({
      resultado: 'pendencia-identificada',
      proximaProvidencia: 'Conferir o termo de embargo',
    });
    expect(await documentos()).toEqual(antes);
    const resumoAntes = await resumo();
    for (const item of ['car', 'consulta-embargo']) {
      await pedir({
        method: 'PUT',
        url: `/fichas/demo-1/documentos/${item}`,
        payload: { situacao: 'conferido' },
      });
    }
    expect(await resumo()).toEqual(resumoAntes);
  });
});

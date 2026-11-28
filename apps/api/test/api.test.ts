import type { Mensageiro } from '@produdoc/aplicacao';
import {
  CifradorDeSenhaFalso,
  ConsultaDeEmbargosFixa,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  AtividadeProdutivaSchema,
  BoasVindasEnviadasSchema,
  ConfirmacaoSchema,
  EtapaSchema,
  ErroSchema,
  FichaDetalheSchema,
  AcessosDaFichaSchema,
  ChecagemDeEmbargoSchema,
  ListaDeFichasSchema,
  PapelSchema,
  SessaoSchema,
  UsuarioSchema,
  NomeDoCampoSchema,
  OrigemDoDadoSchema,
  ParentescoSchema,
  SituacaoDeDocumentoSchema,
  TipoDeDocumentoSchema,
  TipoDePosseSchema,
} from '@produdoc/contratos';
import {
  ATIVIDADES_PRODUTIVAS,
  CONFIRMACOES,
  ETAPAS,
  NOMES_DOS_CAMPOS,
  PAPEIS,
  ORIGENS_DO_DADO,
  PARENTESCOS,
  SITUACOES_DE_DOCUMENTO,
  TIPOS_DE_DOCUMENTO,
  TIPOS_DE_POSSE,
} from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { montarApp, type Dependencias } from '../src/composicao';
import {
  carregarDadosFicticios,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';
import type { InjectOptions } from 'fastify';

/**
 * Testes de contrato: toda resposta da API é validada contra o schema publicado em @produdoc/contratos.
 * Se a API sair do contrato, estes testes quebram.
 */
const EMAILS = {
  tecnica: 'tecnica@cooperativa-exemplo.org',
  gestora: 'gestora@cooperativa-exemplo.org',
  empaer: 'tecnico@empaer-exemplo.org',
} as const;
type Quem = keyof typeof EMAILS;

const montar = async (sobrescritas: Partial<Dependencias> = {}) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const trilha = new TrilhaDeAuditoriaEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const mensageiro = new MensageiroEspiao();
  await carregarDadosFicticios(repositorio, new Date('2026-11-28T12:00:00Z'));
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app } = montarApp({
    repositorio,
    usuarios,
    trilha,
    cifrador,
    sessoes: new SessoesEmMemoria(),
    mensageiro,
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(),
    tokenDeVerificacaoWhatsApp: 'segredo',
    log: false,
    ...sobrescritas,
  });

  const tokens = new Map<Quem, string>();
  const entrar = async (quem: Quem) => {
    if (!tokens.has(quem)) {
      const r = await app.inject({
        method: 'POST',
        url: '/sessoes',
        payload: { email: EMAILS[quem], senha: SENHA_DE_DEMONSTRACAO },
      });
      tokens.set(quem, SessaoSchema.parse(r.json()).token);
    }
    return tokens.get(quem)!;
  };
  /** Requisição do painel autenticada (padrão: técnica da cooperativa). */
  const pedir = async (opcoes: InjectOptions, quem: Quem = 'tecnica') =>
    app.inject({
      ...opcoes,
      headers: { ...opcoes.headers, authorization: `Bearer ${await entrar(quem)}` },
    });
  return { app, pedir, mensageiro, trilha };
};

describe('contrato × domínio', () => {
  it('enums do contrato estão em sincronia com o domínio', () => {
    expect(TipoDeDocumentoSchema.options).toEqual([...TIPOS_DE_DOCUMENTO]);
    expect(SituacaoDeDocumentoSchema.options).toEqual([...SITUACOES_DE_DOCUMENTO]);
    expect(OrigemDoDadoSchema.options).toEqual([...ORIGENS_DO_DADO]);
    expect(ConfirmacaoSchema.options).toEqual([...CONFIRMACOES]);
    expect(TipoDePosseSchema.options).toEqual([...TIPOS_DE_POSSE]);
    expect(AtividadeProdutivaSchema.options).toEqual([...ATIVIDADES_PRODUTIVAS]);
    expect(ParentescoSchema.options).toEqual([...PARENTESCOS]);
    expect(NomeDoCampoSchema.options).toEqual([...NOMES_DOS_CAMPOS]);
    expect(EtapaSchema.options).toEqual([...ETAPAS]);
    expect(PapelSchema.options).toEqual([...PAPEIS]);
  });
});

describe('API do painel', () => {
  it('GET /fichas devolve a fila no contrato, com irregular primeiro', async () => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'GET', url: '/fichas?uf=MT' });
    expect(r.statusCode).toBe(200);
    const corpo = ListaDeFichasSchema.parse(r.json());
    expect(corpo.itens[0]?.id).toBe('demo-3');
  });

  it('POST /fichas cria (201) e não expõe CPF sem máscara', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'Nova Família',
        telefone: '65999990099',
        cpf: '52998224725',
        municipio: 'Cáceres',
        uf: 'MT',
      },
    });
    expect(r.statusCode).toBe(201);
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.cpfMascarado).toBe('***.982.247-**');
    expect(r.body).not.toContain('52998224725');
  });

  it.each([
    [{ telefone: '65999990001' }, 409, 'TELEFONE_JA_CADASTRADO'],
    [{ telefone: '123' }, 422, 'TELEFONE_INVALIDO'],
    [{ uf: 'MTX' }, 422, 'ENTRADA_INVALIDA'],
  ])('POST /fichas com %o → %i', async (extra, status, codigo) => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'X Y',
        telefone: '65999990098',
        municipio: 'Cáceres',
        uf: 'MT',
        ...extra,
      },
    });
    expect(r.statusCode).toBe(status);
    expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
  });

  it('ficha criada pelo painel nasce com origem painel na instituição de quem criou e entra na fila dele', async () => {
    const { pedir } = await montar();
    const criada = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'POST',
          url: '/fichas',
          payload: {
            nomeResponsavel: 'Nova Família',
            telefone: '65999990099',
            municipio: 'Cáceres',
            uf: 'MT',
          },
        })
      ).json(),
    );
    expect(criada).toMatchObject({
      origem: 'painel',
      instituicaoId: 'cooperativa-exemplo',
      intermediarioId: 'tecnico-exemplo',
    });
    const fila = ListaDeFichasSchema.parse((await pedir({ url: '/fichas' })).json());
    expect(fila.itens.find((f) => f.id === criada.id)).toMatchObject({
      origem: 'painel',
      instituicaoId: 'cooperativa-exemplo',
    });
    // Outra instituição não a vê.
    const filaDaEmpaer = ListaDeFichasSchema.parse(
      (await pedir({ url: '/fichas' }, 'empaer')).json(),
    );
    expect(filaDaEmpaer.itens.map((f) => f.id)).not.toContain(criada.id);
  });

  describe('POST /fichas/:id/boas-vindas', () => {
    const criar = async (pedir: Awaited<ReturnType<typeof montar>>['pedir']) =>
      FichaDetalheSchema.parse(
        (
          await pedir({
            method: 'POST',
            url: '/fichas',
            payload: {
              nomeResponsavel: 'Nova Família',
              telefone: '65999990099',
              municipio: 'Cáceres',
              uf: 'MT',
            },
          })
        ).json(),
      );

    it('com consentimento envia ao telefone cadastrado (200, no contrato)', async () => {
      const { pedir, mensageiro } = await montar();
      const ficha = await criar(pedir);
      const r = await pedir({
        method: 'POST',
        url: `/fichas/${ficha.id}/boas-vindas`,
        payload: { consentimentoConfirmado: true },
      });
      expect(r.statusCode).toBe(200);
      expect(BoasVindasEnviadasSchema.parse(r.json()).enviadaEm).toBeTruthy();
      expect(mensageiro.enviadas).toHaveLength(1);
      expect(mensageiro.enviadas[0]?.telefone).toBe('5565999990099');
    });

    it.each([
      [{ consentimentoConfirmado: false }, 'CONSENTIMENTO_NAO_CONFIRMADO'],
      [{}, 'ENTRADA_INVALIDA'],
    ])('sem consentimento (%o) → 422 %s e nada é enviado', async (payload, codigo) => {
      const { pedir, mensageiro } = await montar();
      const ficha = await criar(pedir);
      const r = await pedir({
        method: 'POST',
        url: `/fichas/${ficha.id}/boas-vindas`,
        payload,
      });
      expect(r.statusCode).toBe(422);
      expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
      expect(mensageiro.enviadas).toEqual([]);
    });

    it('segundo envio → 409 BOAS_VINDAS_JA_ENVIADAS, sem reenviar; o envio fica na linha do tempo', async () => {
      const { pedir, mensageiro } = await montar();
      const ficha = await criar(pedir);
      const url = `/fichas/${ficha.id}/boas-vindas`;
      const payload = { consentimentoConfirmado: true };
      expect((await pedir({ method: 'POST', url, payload })).statusCode).toBe(200);
      const segundo = await pedir({ method: 'POST', url, payload });
      expect(segundo.statusCode).toBe(409);
      expect(ErroSchema.parse(segundo.json()).codigo).toBe('BOAS_VINDAS_JA_ENVIADAS');
      expect(mensageiro.enviadas).toHaveLength(1);
      const detalhe = FichaDetalheSchema.parse(
        (await pedir({ method: 'GET', url: `/fichas/${ficha.id}` })).json(),
      );
      expect(detalhe.eventos.filter((e) => e.tipo === 'boas-vindas-enviada')).toEqual([
        expect.objectContaining({
          autor: 'tecnico-exemplo',
          consentimentoConfirmadoPor: 'tecnico-exemplo',
          telefone: '5565999990099',
        }),
      ]);
    });

    it.each([
      ['lead do WhatsApp na fila geral (demo-3), por outra instituição', 'demo-3', 'empaer'],
      ['lead do WhatsApp na fila geral (demo-3), pela cooperativa', 'demo-3', 'tecnica'],
      ['ficha do WhatsApp já atribuída (demo-1)', 'demo-1', 'tecnica'],
    ] as const)('%s → 422 BOAS_VINDAS_NAO_PERMITIDA, nada enviado', async (_nome, id, quem) => {
      const { pedir, mensageiro } = await montar();
      const r = await pedir(
        {
          method: 'POST',
          url: `/fichas/${id}/boas-vindas`,
          payload: { consentimentoConfirmado: true },
        },
        quem,
      );
      expect(r.statusCode).toBe(422);
      expect(ErroSchema.parse(r.json()).codigo).toBe('BOAS_VINDAS_NAO_PERMITIDA');
      expect(mensageiro.enviadas).toEqual([]);
    });

    it('ficha de outra instituição → 404 e nada é enviado', async () => {
      const { pedir, mensageiro } = await montar();
      const ficha = await criar(pedir);
      const r = await pedir(
        {
          method: 'POST',
          url: `/fichas/${ficha.id}/boas-vindas`,
          payload: { consentimentoConfirmado: true },
        },
        'empaer',
      );
      expect(r.statusCode).toBe(404);
      expect(mensageiro.enviadas).toEqual([]);
    });
  });

  it('POST /fichas inválida devolve ENTRADA_INVALIDA com `campos` estruturados', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/fichas',
      payload: { nomeResponsavel: 'X', telefone: '65999990098', municipio: 'Cáceres', uf: 'MTX' },
    });
    expect(r.statusCode).toBe(422);
    const erro = ErroSchema.parse(r.json());
    expect(erro.codigo).toBe('ENTRADA_INVALIDA');
    expect(erro.campos?.map((c) => c.campo).sort()).toEqual(['nomeResponsavel', 'uf']);
    expect(erro.campos?.every((c) => c.motivo.length > 0)).toBe(true);
    expect(erro.mensagem).toContain('uf:');
  });

  it('GET /fichas/:id inexistente → 404 no contrato de erro', async () => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'GET', url: '/fichas/nao-existe' });
    expect(r.statusCode).toBe(404);
    expect(ErroSchema.parse(r.json()).codigo).toBe('FICHA_NAO_ENCONTRADA');
  });

  it('PUT documento atualiza a ficha e avisa o agricultor', async () => {
    const { pedir, mensageiro } = await montar();
    const r = await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-2/documentos/identidade',
        payload: { situacao: 'conferido' },
      },
      'empaer',
    );
    expect(r.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(r.json()).proximoPasso?.tipo).toBe('comprovante-residencia');
    expect(mensageiro.enviadas).toHaveLength(1);
  });
});

describe('dados cadastrais', () => {
  it('GET /fichas/:id traz os dados com origem e confirmação, sem CPF de membro aberto', async () => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'GET', url: '/fichas/demo-1' });
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.dadosCadastrais.areaHectares).toMatchObject({
      valor: 18,
      origem: 'audio',
      confirmacao: 'rascunho',
    });
    expect(ficha.dadosCadastrais.tipoDePosse?.confirmacao).toBe('confirmado-pelo-intermediario');
    expect(ficha.dadosCadastrais.membros?.valor[0]?.cpfMascarado).toBe('***.982.247-**');
    expect(r.body).not.toContain('52998224725');
  });

  it('PUT /fichas/:id/dados/:campo grava como intermediário e guarda o valor anterior', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/dados/areaHectares',
      payload: { valor: 20 },
    });
    expect(r.statusCode).toBe(200);
    const area = FichaDetalheSchema.parse(r.json()).dadosCadastrais.areaHectares;
    expect(area).toMatchObject({
      valor: 20,
      origem: 'intermediario',
      confirmacao: 'confirmado-pelo-intermediario',
    });
    expect(area?.historico[0]).toMatchObject({ valor: 18, origem: 'audio' });
  });

  it.each([
    ['areaHectares', { valor: 'grande' }, 'ENTRADA_INVALIDA'],
    ['tipoDePosse', { valor: 'grilada' }, 'ENTRADA_INVALIDA'],
    ['membros', { valor: [{ nome: 'Ana', parentesco: 'conjuge', cpf: '111' }] }, 'CPF_INVALIDO'],
  ])('PUT dados/%s com %o → 422 %s', async (campo, payload, codigo) => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'PUT', url: `/fichas/demo-1/dados/${campo}`, payload });
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
  });

  it('PUT em campo desconhecido → 422', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/dados/senha',
      payload: { valor: 'x' },
    });
    expect(r.statusCode).toBe(422);
  });

  it('POST confirmacao confere dado que veio do áudio; campo vazio → 422', async () => {
    const { pedir } = await montar();
    const ok = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/dados/areaHectares/confirmacao',
    });
    expect(FichaDetalheSchema.parse(ok.json()).dadosCadastrais.areaHectares?.confirmacao).toBe(
      'confirmado-pelo-intermediario',
    );
    const vazio = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/dados/rendaAnualEstimada/confirmacao',
    });
    expect(vazio.statusCode).toBe(422);
    expect(ErroSchema.parse(vazio.json()).codigo).toBe('CAMPO_VAZIO');
  });
});

describe('acompanhamento do cadastro', () => {
  it('fila filtra por etapa e por instituição e traz etapa e atribuição no resumo', async () => {
    const { pedir } = await montar();
    const leads = ListaDeFichasSchema.parse(
      (await pedir({ url: '/fichas?etapa=novo-lead' })).json(),
    );
    expect(leads.itens.map((f) => f.id)).toEqual(['demo-3']);
    expect(leads.itens[0]).toMatchObject({
      etapa: 'novo-lead',
      instituicaoId: null,
      intermediarioId: null,
    });
    const coop = ListaDeFichasSchema.parse(
      (await pedir({ url: '/fichas?instituicaoId=cooperativa-exemplo' })).json(),
    );
    expect(coop.itens.map((f) => f.id)).toEqual(['demo-1']);
  });

  it('PUT etapa move a ficha e registra o evento na linha do tempo', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-3/etapa',
      payload: { etapa: 'em-conferencia', observacao: 'Vou visitar' },
    });
    expect(r.statusCode).toBe(200);
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.etapa).toBe('em-conferencia');
    expect(ficha.eventos.at(-1)).toMatchObject({
      tipo: 'etapa-alterada',
      de: 'novo-lead',
      observacao: 'Vou visitar',
    });
  });

  it.each([
    [{ etapa: 'pronto-para-proposta' }, 'TRANSICAO_INVALIDA'],
    [{ etapa: 'encerrado' }, 'MOTIVO_OBRIGATORIO'],
    [{ etapa: 'aprovado' }, 'ENTRADA_INVALIDA'],
    [{}, 'ENTRADA_INVALIDA'],
  ])('PUT etapa %o → 422 %s', async (payload, codigo) => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'PUT', url: '/fichas/demo-3/etapa', payload });
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe(codigo);
  });

  it('pronto para proposta com documento pendente → PENDENCIAS_ABERTAS', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/etapa',
      payload: { etapa: 'pronto-para-proposta' },
    });
    expect(ErroSchema.parse(r.json()).codigo).toBe('PENDENCIAS_ABERTAS');
  });

  it('PUT atribuicao: quem está logado assume o lead para a própria instituição', async () => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'PUT', url: '/fichas/demo-3/atribuicao', payload: {} });
    expect(FichaDetalheSchema.parse(r.json())).toMatchObject({
      instituicaoId: 'cooperativa-exemplo',
      intermediarioId: 'tecnico-exemplo',
    });
    const nada = await pedir({ method: 'PUT', url: '/fichas/nada/atribuicao', payload: {} });
    expect(nada.statusCode).toBe(404);
  });

  it('o autor dos eventos é o usuário da sessão, mesmo que o corpo diga outro', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-3/etapa',
      payload: { etapa: 'em-conferencia', autor: 'outra-pessoa' },
    });
    expect(FichaDetalheSchema.parse(r.json()).eventos.at(-1)?.autor).toBe('tecnico-exemplo');
  });

  it('só a gestora distribui para colega; técnica recebe 403', async () => {
    const { pedir } = await montar();
    const negado = await pedir({
      method: 'PUT',
      url: '/fichas/demo-3/atribuicao',
      payload: { intermediarioId: 'admin-exemplo' },
    });
    expect(negado.statusCode).toBe(403);
    expect(ErroSchema.parse(negado.json()).codigo).toBe('ACESSO_NEGADO');
    const ok = await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-3/atribuicao',
        payload: { intermediarioId: 'tecnico-exemplo' },
      },
      'gestora',
    );
    expect(FichaDetalheSchema.parse(ok.json()).intermediarioId).toBe('tecnico-exemplo');
    const deFora = await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-1/atribuicao',
        payload: { intermediarioId: 'tecnico-exemplo-2' },
      },
      'gestora',
    );
    expect(ErroSchema.parse(deFora.json()).codigo).toBe('INTERMEDIARIO_INVALIDO');
  });
});

describe('login e sessão', () => {
  it('POST /sessoes com login de demonstração devolve sessão no contrato', async () => {
    const { app } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'Tecnica@Cooperativa-Exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
    });
    expect(r.statusCode).toBe(201);
    expect(SessaoSchema.parse(r.json()).usuario).toEqual({
      id: 'tecnico-exemplo',
      nome: 'Técnica da Cooperativa (demo)',
      email: 'tecnica@cooperativa-exemplo.org',
      instituicaoId: 'cooperativa-exemplo',
      papel: 'intermediario',
    });
    expect(r.body).not.toContain('falso:');
  });

  it.each([
    { email: 'tecnica@cooperativa-exemplo.org', senha: 'errada' },
    { email: 'ninguem@exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
  ])('login inválido %o → 401 CREDENCIAIS_INVALIDAS', async (payload) => {
    const { app } = await montar();
    const r = await app.inject({ method: 'POST', url: '/sessoes', payload });
    expect(r.statusCode).toBe(401);
    expect(ErroSchema.parse(r.json()).codigo).toBe('CREDENCIAIS_INVALIDAS');
  });

  it.each([undefined, 'Bearer inventado', 'Basic abc'])(
    'rota do painel com Authorization %o → 401',
    async (authorization) => {
      const { app } = await montar();
      const r = await app.inject({
        url: '/fichas',
        ...(authorization ? { headers: { authorization } } : {}),
      });
      expect(r.statusCode).toBe(401);
      expect(ErroSchema.parse(r.json()).codigo).toBe('SESSAO_INVALIDA');
    },
  );

  it('GET /sessoes/atual devolve quem está logado', async () => {
    const { pedir } = await montar();
    const r = await pedir({ url: '/sessoes/atual' }, 'gestora');
    expect(UsuarioSchema.parse(r.json()).papel).toBe('administrador-da-instituicao');
  });

  it('webhook e saúde continuam públicos', async () => {
    const { app } = await montar();
    expect((await app.inject({ url: '/saude' })).statusCode).toBe(200);
    expect(
      (await app.inject({ method: 'POST', url: '/webhooks/whatsapp', payload: {} })).statusCode,
    ).toBe(200);
  });
});

describe('isolamento entre instituições', () => {
  it('cada instituição vê só as suas fichas e os leads da fila geral', async () => {
    const { pedir } = await montar();
    const ids = async (quem: 'tecnica' | 'empaer') =>
      ListaDeFichasSchema.parse((await pedir({ url: '/fichas' }, quem)).json())
        .itens.map((f) => f.id)
        .sort();
    expect(await ids('tecnica')).toEqual(['demo-1', 'demo-3']);
    expect(await ids('empaer')).toEqual(['demo-2', 'demo-3']);
  });

  it('ficha de outra instituição responde 404 em leitura e escrita', async () => {
    const { pedir } = await montar();
    expect((await pedir({ url: '/fichas/demo-1' }, 'empaer')).statusCode).toBe(404);
    const escrita = await pedir(
      { method: 'PUT', url: '/fichas/demo-1/dados/areaHectares', payload: { valor: 1 } },
      'empaer',
    );
    expect(escrita.statusCode).toBe(404);
  });

  it('lead assumido some da fila das outras instituições', async () => {
    const { pedir } = await montar();
    await pedir({ method: 'PUT', url: '/fichas/demo-3/atribuicao', payload: {} });
    const daEmpaer = ListaDeFichasSchema.parse((await pedir({ url: '/fichas' }, 'empaer')).json());
    expect(daEmpaer.itens.map((f) => f.id)).toEqual(['demo-2']);
  });
});

describe('trilha de acesso', () => {
  it('gestora vê quem acessou a ficha; técnica recebe 403', async () => {
    const { pedir } = await montar();
    await pedir({ url: '/fichas/demo-1' });
    await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/dados/areaHectares',
      payload: { valor: 19 },
    });
    const r = await pedir({ url: '/fichas/demo-1/acessos' }, 'gestora');
    const acessos = AcessosDaFichaSchema.parse(r.json()).itens.map((a) => [a.usuarioId, a.acao]);
    expect(acessos).toEqual([
      ['tecnico-exemplo', 'visualizou'],
      ['tecnico-exemplo', 'alterou'],
      ['admin-exemplo', 'visualizou'],
    ]);
    const negado = await pedir({ url: '/fichas/demo-1/acessos' });
    expect(negado.statusCode).toBe(403);
  });
});

describe('webhook do WhatsApp', () => {
  it('verificação: devolve o challenge só com o token certo', async () => {
    const { app } = await montar();
    const ok = await app.inject({
      method: 'GET',
      url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=segredo&hub.challenge=abc',
    });
    expect(ok.body).toBe('abc');
    const negado = await app.inject({
      method: 'GET',
      url: '/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=errado&hub.challenge=abc',
    });
    expect(negado.statusCode).toBe(403);
  });

  it('mensagem de número novo cria ficha e responde; payload fora do contrato não derruba', async () => {
    const { app, mensageiro } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ wa_id: '5565999990077', profile: { name: 'Seu Zé' } }],
                  messages: [
                    {
                      from: '5565999990077',
                      id: 'w1',
                      timestamp: '1',
                      type: 'text',
                      text: { body: 'oi' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    });
    expect(r.statusCode).toBe(200);
    expect(mensageiro.enviadas[0]?.telefone).toBe('5565999990077');

    const lixo = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: { foo: 1 },
    });
    expect(lixo.statusCode).toBe(200);
  });
  it('lote com duas mensagens: a primeira falha, a segunda é atendida, e a resposta é 200 (sem debug)', async () => {
    const enviadas: { telefone: string; texto: string }[] = [];
    const mensageiro: Mensageiro = {
      async enviarTexto(telefone, texto) {
        if (telefone === '5565999990077') throw new Error('Meta fora do ar');
        enviadas.push({ telefone, texto });
      },
    };
    const { app } = await montar({ mensageiro });
    const mensagem = (from: string, id: string) => ({
      from,
      id,
      timestamp: '1',
      type: 'text',
      text: { body: 'oi' },
    });
    const r = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [mensagem('5565999990077', 'a'), mensagem('5565999990001', 'b')],
                },
              },
            ],
          },
        ],
      },
    });
    expect(r.statusCode).toBe(200);
    expect(enviadas.map((e) => e.telefone)).toEqual(['5565999990001']);
  });
});

describe('POST /fichas/:id/checagens/embargo', () => {
  const comEmbargo = new ConsultaDeEmbargosFixa({
    '52998224725': [{ numero: '569404-E', data: '2025-01-10', uf: 'MT', municipio: 'Poconé' }],
  });

  it('com embargo: irregular, número do termo e data da base no contrato, e CPF mascarado', async () => {
    const { pedir } = await montar({ consultaDeEmbargos: comEmbargo });
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
    expect(r.statusCode).toBe(200);
    const corpo = ChecagemDeEmbargoSchema.parse(r.json());
    expect(corpo.situacao).toBe('irregular');
    expect(corpo.dataDaBase).toBe('2026-11-27');
    expect(corpo.termos[0]?.numero).toBe('569404-E');
    const doc = corpo.ficha.documentos.find((d) => d.tipo === 'consulta-embargo');
    expect(doc?.situacao).toBe('irregular');
    expect(doc?.observacao).toContain('569404-E');
    expect(r.body).not.toContain('52998224725');
  });

  it('sem embargo: conferido', async () => {
    const { pedir } = await montar({ consultaDeEmbargos: new ConsultaDeEmbargosFixa() });
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
    expect(ChecagemDeEmbargoSchema.parse(r.json()).situacao).toBe('conferido');
  });

  it('ficha sem CPF → 422 CPF_NAO_INFORMADO', async () => {
    const { pedir } = await montar({ consultaDeEmbargos: comEmbargo });
    const criada = await pedir({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'Sem Cpf',
        telefone: '65999990077',
        municipio: 'Cáceres',
        uf: 'MT',
      },
    });
    const { id } = FichaDetalheSchema.parse(criada.json());
    const r = await pedir({ method: 'POST', url: `/fichas/${id}/checagens/embargo` });
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe('CPF_NAO_INFORMADO');
  });

  it('ficha de outra instituição → 404', async () => {
    const { pedir } = await montar({ consultaDeEmbargos: comEmbargo });
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' }, 'empaer');
    expect(r.statusCode).toBe(404);
  });

  it('exige sessão → 401', async () => {
    const { app } = await montar({ consultaDeEmbargos: comEmbargo });
    const r = await app.inject({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
    expect(r.statusCode).toBe(401);
  });

  it('base não carregada (padrão) → 503 BASE_DE_EMBARGOS_INDISPONIVEL', async () => {
    const { pedir } = await montar();
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
    expect(r.statusCode).toBe(503);
    expect(ErroSchema.parse(r.json()).codigo).toBe('BASE_DE_EMBARGOS_INDISPONIVEL');
  });

  it('sem consentimento registrado (#9 pendente) a checagem sem operador fica bloqueada', async () => {
    const { SemConsentimentoRegistrado } =
      await import('../src/adaptadores/saida/sem-consentimento-registrado');
    expect(await new SemConsentimentoRegistrado().registrado()).toBe(false);
  });
});

const webhookDe = (telefone: string, mensagem: Record<string, unknown>) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            messages: [{ from: telefone, id: 'w1', timestamp: '1', ...mensagem }],
          },
        },
      ],
    },
  ],
});

describe('linha do tempo da ficha (#21)', () => {
  it('traz mensagens recebidas (texto e transcrição) e enviadas, mudanças de documento e de campo, com autor e data', async () => {
    const { app, pedir } = await montar();
    const receber = (mensagem: Record<string, unknown>) =>
      app.inject({
        method: 'POST',
        url: '/webhooks/whatsapp',
        payload: webhookDe('5565999990001', mensagem),
      });
    await receber({ id: 'wamid.1', type: 'text', text: { body: 'Bom dia' } });
    await receber({ id: 'wamid.2', type: 'audio', audio: { id: 'midia-1' } });
    await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/documentos/car',
      payload: { situacao: 'irregular', observacao: 'CAR suspenso' },
    });
    await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/dados/areaHectares',
      payload: { valor: 20 },
    });
    await pedir({ method: 'POST', url: '/fichas/demo-1/mensagens', payload: { texto: 'Oi!' } });

    const r = await pedir({ url: '/fichas/demo-1' });
    expect(r.statusCode).toBe(200);
    const eventos = FichaDetalheSchema.parse(r.json()).eventos;
    const resumo = eventos.map((e) => [
      e.tipo,
      e.autor,
      'formato' in e ? e.formato : undefined,
      'automatica' in e ? e.automatica : undefined,
    ]);
    expect(resumo.slice(-8)).toEqual([
      ['mensagem-recebida', 'agricultor', 'texto', undefined],
      ['mensagem-enviada', 'sistema', undefined, true],
      ['mensagem-recebida', 'agricultor', 'transcricao', undefined],
      ['mensagem-enviada', 'sistema', undefined, true],
      ['documento-alterado', 'tecnico-exemplo', undefined, undefined],
      ['mensagem-enviada', 'sistema', undefined, true],
      ['dado-alterado', 'tecnico-exemplo', undefined, undefined],
      ['mensagem-enviada', 'tecnico-exemplo', undefined, false],
    ]);
    expect(eventos.every((e) => !Number.isNaN(Date.parse(e.em)))).toBe(true);
    expect(eventos).toContainEqual(
      expect.objectContaining({ tipo: 'mensagem-recebida', texto: 'Bom dia' }) as never,
    );
  });

  it('mensagem encaminhada fica em destaque na fila e na ficha até uma pessoa responder', async () => {
    const { app, pedir } = await montar();
    const antes = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(antes.aguardandoResposta).toBe(false);

    await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: webhookDe('5565999990001', {
        id: 'wamid.3',
        type: 'text',
        text: { body: 'socorro' },
      }),
    });
    const fila = ListaDeFichasSchema.parse((await pedir({ url: '/fichas' })).json());
    expect(fila.itens.filter((f) => f.aguardandoResposta).map((f) => f.id)).toEqual([
      'demo-3',
      'demo-1',
    ]);
    expect(fila.itens[0]?.aguardandoResposta).toBe(true);
    expect(fila.itens[1]?.aguardandoResposta).toBe(true);

    await pedir({ method: 'POST', url: '/fichas/demo-1/mensagens', payload: { texto: 'Já vou' } });
    const depois = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(depois.aguardandoResposta).toBe(false);
    const filaDepois = ListaDeFichasSchema.parse((await pedir({ url: '/fichas' })).json());
    expect(filaDepois.itens.find((f) => f.id === 'demo-3')?.aguardandoResposta).toBe(true);
    expect(filaDepois.itens.find((f) => f.id === 'demo-1')?.aguardandoResposta).toBe(false);
  });

  it('POST /fichas/:id/mensagens envia pelo mesmo número do WhatsApp e devolve a ficha (201)', async () => {
    const { pedir, mensageiro } = await montar();
    const r = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/mensagens',
      payload: { texto: 'Bom dia, Maria! Sou da cooperativa.' },
    });
    expect(r.statusCode).toBe(201);
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ficha.eventos.at(-1)).toMatchObject({
      tipo: 'mensagem-enviada',
      autor: 'tecnico-exemplo',
      automatica: false,
      texto: 'Bom dia, Maria! Sou da cooperativa.',
    });
    expect(mensageiro.enviadas).toEqual([
      { telefone: '5565999990001', texto: 'Bom dia, Maria! Sou da cooperativa.' },
    ]);
  });

  it('respeita a instituição: outra instituição recebe 404 e nada é enviado; sem sessão, 401', async () => {
    const { app, pedir, mensageiro } = await montar();
    const r = await pedir(
      { method: 'POST', url: '/fichas/demo-1/mensagens', payload: { texto: 'Oi' } },
      'empaer',
    );
    expect(r.statusCode).toBe(404);
    expect(ErroSchema.parse(r.json()).codigo).toBe('FICHA_NAO_ENCONTRADA');
    const semSessao = await app.inject({
      method: 'POST',
      url: '/fichas/demo-1/mensagens',
      payload: { texto: 'Oi' },
    });
    expect(semSessao.statusCode).toBe(401);
    expect(mensageiro.enviadas).toEqual([]);
  });

  it('mensagem vazia, longa demais ou sem texto → 422 com o código exato', async () => {
    const { pedir, mensageiro } = await montar();
    const casos: [Record<string, unknown>, string][] = [
      [{ texto: '' }, 'MENSAGEM_VAZIA'],
      [{ texto: '   ' }, 'MENSAGEM_VAZIA'],
      [{ texto: 'x'.repeat(4097) }, 'MENSAGEM_LONGA_DEMAIS'],
      [{}, 'ENTRADA_INVALIDA'],
    ];
    for (const [payload, codigo] of casos) {
      const r = await pedir({ method: 'POST', url: '/fichas/demo-1/mensagens', payload });
      expect([r.statusCode, ErroSchema.parse(r.json()).codigo]).toEqual([422, codigo]);
    }
    expect(mensageiro.enviadas).toEqual([]);
  });

  describe('LGPD: CPF digitado em mensagem não volta pela API', () => {
    it('mensagem recebida do agricultor sai mascarada em GET /fichas/:id', async () => {
      const { app, pedir } = await montar();
      await app.inject({
        method: 'POST',
        url: '/webhooks/whatsapp',
        payload: webhookDe('5565999990001', {
          id: 'wamid.cpf',
          type: 'text',
          text: { body: 'meu cpf é 529.982.247-25 ou 52998224725' },
        }),
      });
      const r = await pedir({ url: '/fichas/demo-1' });
      const corpo = r.body;
      expect(corpo).not.toContain('52998224725');
      expect(corpo).not.toContain('529.982.247-25');
      const eventos = FichaDetalheSchema.parse(r.json()).eventos;
      expect(
        eventos.some(
          (e) =>
            e.tipo === 'mensagem-recebida' &&
            e.texto === 'meu cpf é ***.982.247-** ou ***.982.247-**',
        ),
      ).toBe(true);
    });

    it('resposta do intermediário sai mascarada na ficha, mas inteira para o agricultor', async () => {
      const { pedir, mensageiro } = await montar();
      const r = await pedir({
        method: 'POST',
        url: '/fichas/demo-1/mensagens',
        payload: { texto: 'Confirme o CPF 529.982.247-25' },
      });
      expect(r.statusCode).toBe(201);
      expect(r.body).not.toContain('529.982.247-25');
      expect(r.body).toContain('Confirme o CPF ***.982.247-**');
      expect(mensageiro.enviadas[0]?.texto).toBe('Confirme o CPF 529.982.247-25');
    });
  });
});

describe('webhook: entrega repetida e falha do bot (#21)', () => {
  const entregar = (app: Awaited<ReturnType<typeof montar>>['app'], id: string, texto: string) =>
    app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: webhookDe('5565999990001', { id, type: 'text', text: { body: texto } }),
    });

  it('a Meta reenviando o mesmo id não duplica a mensagem na linha do tempo', async () => {
    const { app, pedir, mensageiro } = await montar();
    expect((await entregar(app, 'wamid.7', 'oi')).statusCode).toBe(200);
    expect((await entregar(app, 'wamid.7', 'oi')).statusCode).toBe(200);
    const eventos = FichaDetalheSchema.parse(
      (await pedir({ url: '/fichas/demo-1' })).json(),
    ).eventos;
    expect(eventos.filter((e) => e.tipo === 'mensagem-recebida' && e.texto === 'oi')).toHaveLength(
      1,
    );
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('responde 200 mesmo se o envio da resposta do bot falhar, e a mensagem fica guardada', async () => {
    const { app, pedir, mensageiro } = await montar();
    mensageiro.enviarTexto = () => Promise.reject(new Error('Meta fora do ar'));
    expect((await entregar(app, 'wamid.8', 'socorro')).statusCode).toBe(200);
    const ficha = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(ficha.aguardandoResposta).toBe(true);
    expect(ficha.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-recebida', texto: 'socorro' });
  });
});

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CifradorDeSenhaFalso,
  ConsultaDeEmbargosFixa,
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
  AtividadeProdutivaSchema,
  BoasVindasEnviadasSchema,
  CamadaSchema,
  ListaDeModelosSchema,
  ListaDeRequisitosSchema,
  ModeloDeChecklistSchema,
  RequisitoSchema,
  PrevisaoDeAplicabilidadeSchema,
  SituacaoDoRequisitoSchema,
  ConfirmacaoSchema,
  EtapaSchema,
  ErroSchema,
  FichaAposAtualizarDocumentoSchema,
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
  CAMADAS,
  SITUACOES_DO_REQUISITO,
  TIPOS_DE_POSSE,
} from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { PoliticaDeEmbargoDeDemonstracao } from '../src/adaptadores/saida/politica-de-embargo';
import { ConsultaDeEmbargosEmArquivo } from '../src/adaptadores/saida/embargos-ibama/consulta-em-arquivo';
import { configDosEmbargos, montarApp, type Dependencias } from '../src/composicao';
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
  const requisitos = new RepositorioDeRequisitosEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const trilha = new TrilhaDeAuditoriaEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const mensageiro = new MensageiroEspiao();
  const agora = new Date('2026-11-28T12:00:00Z');
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(agora)).executar();
  await carregarDadosFicticios(repositorio, requisitos, agora);
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app, webhookOcioso } = montarApp({
    segredoDoWebhookWhatsApp: SEGREDO_DO_WEBHOOK,
    repositorio,
    requisitos,
    usuarios,
    trilha,
    cifrador,
    sessoes: new SessoesEmMemoria(),
    mensageiro,
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(),
    log: false,
    // Nunca o caminho padrão (apps/api/dados/embargos-ibama.json pode existir na máquina) e checagem ligada.
    consultaDeEmbargos: new ConsultaDeEmbargosFixa({}, '2026-11-27', false),
    politicaDeEmbargo: new PoliticaDeEmbargoDeDemonstracao(true),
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
  /** Entrega uma mensagem pelo webhook e espera o atendimento, que acontece depois do 200. */
  const entregar = async (id: string, texto?: string) => {
    const resposta = await app.inject(webhookDe('5565999990001', id, texto));
    await webhookOcioso();
    return resposta;
  };
  return { app, pedir, entregar, mensageiro, trilha, requisitos, repositorio };
};

describe('contrato × domínio', () => {
  it('enums do contrato estão em sincronia com o domínio', () => {
    expect(SituacaoDoRequisitoSchema.options).toEqual([...SITUACOES_DO_REQUISITO]);
    expect(CamadaSchema.safeParse(0).success).toBe(false);
    expect([1, 2, 3, 4].every((c) => CamadaSchema.safeParse(c).success)).toBe(true);
    expect(CAMADAS).toEqual([1, 2, 3, 4]);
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
    expect(FichaDetalheSchema.parse(r.json()).proximoPasso?.id).toBe('comprovante-residencia');
    expect(mensageiro.enviadas).toHaveLength(1);
  });
});

describe('aviso ao agricultor que não sai (#61)', () => {
  it('PUT do documento responde 200 com a ficha salva e `avisoNaoEnviado`', async () => {
    const { pedir, mensageiro } = await montar();
    mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
    const r = await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-2/documentos/identidade',
        payload: { situacao: 'conferido' },
      },
      'empaer',
    );
    expect(r.statusCode).toBe(200);
    const ficha = FichaAposAtualizarDocumentoSchema.parse(r.json());
    expect(ficha.avisoNaoEnviado).toBe(true);
    expect(ficha.checklist.itens.find((i) => i.id === 'identidade')?.situacao).toBe('conferido');
  });
});

describe('dados cadastrais', () => {
  it('mostra o trecho sem a referência interna e só serve o áudio com acesso à ficha e consentimento', async () => {
    const { pedir, repositorio } = await montar({
      leituraDeAudio: {
        ler: async (ref) => (ref === 'mensagem.ogg' ? new Uint8Array([1, 2, 3]) : undefined),
      },
    });
    const ficha = (await repositorio.buscarPorId('demo-1'))!;
    ficha.registrarDado('comunidade', 'Comunidade de teste', 'audio', ficha.criadaEm, {
      evidenciaDeAudio: { transcricao: 'Moro na comunidade de teste', referencia: 'mensagem.ogg' },
    });
    await repositorio.salvar(ficha);
    const url = '/fichas/demo-1/dados/comunidade/audio';
    const detalhe = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(detalhe.dadosCadastrais.comunidade?.evidenciaDeAudio).toEqual({
      transcricao: 'Moro na comunidade de teste',
      audioDisponivel: true,
    });
    expect(JSON.stringify(detalhe)).not.toContain('mensagem.ogg');
    const audio = await pedir({ url });
    expect(audio.statusCode).toBe(200);
    expect(audio.headers['content-type']).toBe('audio/ogg');
    expect(audio.headers['cache-control']).toBe('private, no-store');
    expect([...audio.rawPayload]).toEqual([1, 2, 3]);
    const cruzado = await pedir({ url }, 'empaer');
    expect(cruzado.statusCode).toBe(404);
    expect(ErroSchema.parse(cruzado.json()).codigo).toBe('FICHA_NAO_ENCONTRADA');
    ficha.pedirExclusaoDosDados(ficha.criadaEm);
    await repositorio.salvar(ficha);
    const revogado = await pedir({ url });
    expect(revogado.statusCode).toBe(404);
    expect(ErroSchema.parse(revogado.json()).codigo).toBe('AUDIO_INDISPONIVEL');
  });

  // O painel manda o cabeçalho JSON em toda requisição, mesmo sem corpo (#129).
  const cabecalhoJson = { 'content-type': 'application/json' };

  it.each([
    ['confirmacao', { confirmacao: 'confirmado-pelo-intermediario' }],
    ['perguntar-novamente', { perguntarNovamente: true }],
  ])(
    'POST %s funciona com cabeçalho JSON e sem corpo, como o painel envia',
    async (acao, campo) => {
      const { pedir } = await montar();
      const r = await pedir({
        method: 'POST',
        url: `/fichas/demo-1/dados/areaHectares/${acao}`,
        headers: cabecalhoJson,
      });
      expect(r.statusCode).toBe(200);
      expect(FichaDetalheSchema.parse(r.json()).dadosCadastrais.areaHectares).toMatchObject(campo);
    },
  );

  it.each([
    ['POST', '/sessoes'],
    ['POST', '/fichas'],
    ['PUT', '/fichas/demo-1/etapa'],
  ] as const)('%s %s com corpo vazio, que é obrigatório → 422', async (method, url) => {
    const { pedir } = await montar();
    const r = await pedir({ method, url, headers: cabecalhoJson });
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe('ENTRADA_INVALIDA');
  });

  it('corpo com __proto__ continua recusado', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/etapa',
      headers: cabecalhoJson,
      payload: '{"etapa":"encerrado","observacao":"x","__proto__":{"a":1}}',
    });
    expect(r.statusCode).not.toBe(200);
  });

  it('marca para perguntar novamente sem enviar mensagem e a confirmação limpa a marca', async () => {
    const { pedir, mensageiro } = await montar();
    const base = '/fichas/demo-1/dados/areaHectares';
    const marcada = await pedir({ method: 'POST', url: base + '/perguntar-novamente' });
    expect(marcada.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(marcada.json()).dadosCadastrais.areaHectares).toMatchObject({
      perguntarNovamente: true,
      confirmacao: 'rascunho',
    });
    expect(mensageiro.enviadas).toHaveLength(0);
    const confirmada = await pedir({ method: 'POST', url: base + '/confirmacao' });
    const campo = FichaDetalheSchema.parse(confirmada.json()).dadosCadastrais.areaHectares;
    expect(campo?.confirmacao).toBe('confirmado-pelo-intermediario');
    expect(campo?.perguntarNovamente).toBeUndefined();
  });

  it('corrige um membro e conserva o CPF mascarado pela posição da versão exibida', async () => {
    const { pedir } = await montar();
    const detalhe = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    const versaoDosMembros = detalhe.dadosCadastrais.membros!.registradoEm;
    const payload = {
      valor: [{ nome: 'Pessoa Exemplo', parentesco: 'responsavel', preservarCpfDaPosicao: 0 }],
      versaoDosMembros,
    };
    const url = '/fichas/demo-1/dados/membros';
    const corrigida = await pedir({ url, method: 'PUT', payload });
    expect(corrigida.statusCode).toBe(200);
    expect(
      FichaDetalheSchema.parse(corrigida.json()).dadosCadastrais.membros?.valor[0],
    ).toMatchObject({
      nome: 'Pessoa Exemplo',
      cpfMascarado: detalhe.dadosCadastrais.membros!.valor[0]!.cpfMascarado,
    });
    const desatualizada = await pedir({
      url,
      method: 'PUT',
      payload: { ...payload, versaoDosMembros: '2020-01-01T00:00:00.000Z' },
    });
    expect(desatualizada.statusCode).toBe(409);
    expect(ErroSchema.parse(desatualizada.json()).codigo).toBe('DADO_DESATUALIZADO');
  });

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

  it('saúde é pública e o webhook não usa sessão, e sim o segredo próprio', async () => {
    const { app } = await montar();
    expect((await app.inject({ url: '/saude' })).statusCode).toBe(200);
    expect(
      (await app.inject({ method: 'POST', url: '/webhooks/whatsapp', payload: {} })).statusCode,
    ).toBe(401);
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

describe('catálogo de requisitos e modelos', () => {
  const novoRequisito = {
    nome: 'Anuência do proprietário',
    nomeSimples: 'a autorização do dono da terra',
    descricao: 'Carta do dono autorizando o crédito.',
    camada: 3,
    orgaoEmissor: 'Proprietário',
    linkDeReferencia: 'https://www.gov.br/incra/pt-br',
    validadeEmDias: 180,
    regras: [{ tiposDePosse: ['arrendada'] }],
  };

  it('GET /requisitos lista o seed do modelo inicial de MT no contrato, ativos e com link', async () => {
    const { pedir } = await montar();
    const r = await pedir({ url: '/requisitos' });
    expect(r.statusCode).toBe(200);
    const { itens } = ListaDeRequisitosSchema.parse(r.json());
    expect(itens.map((i) => i.id)).toContain('consulta-embargo');
    expect(itens).toHaveLength(7);
    for (const i of itens) {
      expect(i.situacao).toBe('ativo');
      expect(i.linkDeReferencia).toMatch(/^https?:\/\//);
      expect(i.revisadoPor).toBe('seed-inicial: Guilherme Magalhães');
    }
    const camada4 = ListaDeRequisitosSchema.parse(
      (await pedir({ url: '/requisitos?camada=4' })).json(),
    );
    expect(camada4.itens.map((i) => i.id)).toEqual(['car', 'consulta-embargo']);
  });

  it('POST /requisitos: a gestora cadastra (201) com revisor e data da sessão', async () => {
    const { pedir } = await montar();
    const r = await pedir(
      { method: 'POST', url: '/requisitos', payload: novoRequisito },
      'gestora',
    );
    expect(r.statusCode).toBe(201);
    expect(RequisitoSchema.parse(r.json())).toMatchObject({
      nome: 'Anuência do proprietário',
      situacao: 'ativo',
      revisadoPor: 'admin-exemplo',
      validadeEmDias: 180,
      regras: [{ tiposDePosse: ['arrendada'] }],
    });
  });

  it('POST /requisitos sem link de referência é recusado (422), e a técnica recebe 403', async () => {
    const { pedir } = await montar();
    const semLink = { ...novoRequisito, linkDeReferencia: undefined };
    const faltando = await pedir(
      { method: 'POST', url: '/requisitos', payload: semLink },
      'gestora',
    );
    expect(faltando.statusCode).toBe(422);
    const vazio = await pedir(
      { method: 'POST', url: '/requisitos', payload: { ...novoRequisito, linkDeReferencia: ' ' } },
      'gestora',
    );
    expect(ErroSchema.parse(vazio.json()).codigo).toBe('LINK_DE_REFERENCIA_OBRIGATORIO');
    const invalido = await pedir(
      {
        method: 'POST',
        url: '/requisitos',
        payload: { ...novoRequisito, linkDeReferencia: 'norma' },
      },
      'gestora',
    );
    expect(ErroSchema.parse(invalido.json()).codigo).toBe('LINK_DE_REFERENCIA_INVALIDO');
    const negado = await pedir({ method: 'POST', url: '/requisitos', payload: novoRequisito });
    expect(negado.statusCode).toBe(403);
    expect(ErroSchema.parse(negado.json()).codigo).toBe('ACESSO_NEGADO');
  });

  it('PUT /requisitos/:id revisa e PUT .../situacao inativa; GET inexistente → 404', async () => {
    const { pedir } = await montar();
    const revisado = await pedir(
      {
        method: 'PUT',
        url: '/requisitos/caf',
        payload: { nomeSimples: 'o CAF novo', validadeEmDias: 365, orgaoEmissor: null },
      },
      'gestora',
    );
    expect(RequisitoSchema.parse(revisado.json())).toMatchObject({
      nomeSimples: 'o CAF novo',
      validadeEmDias: 365,
      orgaoEmissor: null,
      revisadoPor: 'admin-exemplo',
    });
    const inativo = await pedir(
      { method: 'PUT', url: '/requisitos/caf/situacao', payload: { situacao: 'inativo' } },
      'gestora',
    );
    expect(RequisitoSchema.parse(inativo.json()).situacao).toBe('inativo');
    const ativos = ListaDeRequisitosSchema.parse(
      (await pedir({ url: '/requisitos?situacao=ativo' })).json(),
    );
    expect(ativos.itens.map((i) => i.id)).not.toContain('caf');
    expect(RequisitoSchema.parse((await pedir({ url: '/requisitos/caf' })).json()).id).toBe('caf');
    const nada = await pedir({ url: '/requisitos/nao-existe' });
    expect(nada.statusCode).toBe(404);
    expect(ErroSchema.parse(nada.json()).codigo).toBe('REQUISITO_NAO_ENCONTRADO');
    const negado = await pedir({
      method: 'PUT',
      url: '/requisitos/caf/situacao',
      payload: { situacao: 'ativo' },
    });
    expect(negado.statusCode).toBe(403);
  });

  it('modelos: lista o seed de MT, cadastra, revisa, inativa e recusa requisito fora do catálogo', async () => {
    const { pedir } = await montar();
    const lista = ListaDeModelosSchema.parse(
      (await pedir({ url: '/modelos-de-checklist?uf=MT' })).json(),
    );
    expect(lista.itens.map((m) => m.id)).toEqual(['mt-documentos-basicos']);

    const criado = await pedir(
      {
        method: 'POST',
        url: '/modelos-de-checklist',
        payload: {
          nome: 'Pronaf custeio — MT',
          uf: 'MT',
          linhaDeCredito: 'pronaf-custeio',
          requisitoIds: ['cpf', 'car'],
        },
      },
      'gestora',
    );
    expect(criado.statusCode).toBe(201);
    const modelo = ModeloDeChecklistSchema.parse(criado.json());
    expect(modelo).toMatchObject({
      linhaDeCredito: 'pronaf-custeio',
      requisitoIds: ['cpf', 'car'],
    });

    const revisado = await pedir(
      {
        method: 'PUT',
        url: `/modelos-de-checklist/${modelo.id}`,
        payload: { requisitoIds: ['cpf'], linhaDeCredito: null },
      },
      'gestora',
    );
    expect(ModeloDeChecklistSchema.parse(revisado.json())).toMatchObject({
      requisitoIds: ['cpf'],
      linhaDeCredito: null,
    });
    const inativo = await pedir(
      {
        method: 'PUT',
        url: `/modelos-de-checklist/${modelo.id}/situacao`,
        payload: { situacao: 'inativo' },
      },
      'gestora',
    );
    expect(ModeloDeChecklistSchema.parse(inativo.json()).situacao).toBe('inativo');
    expect(
      ModeloDeChecklistSchema.parse(
        (await pedir({ url: `/modelos-de-checklist/${modelo.id}` })).json(),
      ).id,
    ).toBe(modelo.id);

    const fantasma = await pedir(
      {
        method: 'POST',
        url: '/modelos-de-checklist',
        payload: { nome: 'X', uf: 'MT', requisitoIds: ['fantasma'] },
      },
      'gestora',
    );
    expect(fantasma.statusCode).toBe(404);
    expect(ErroSchema.parse(fantasma.json()).codigo).toBe('REQUISITO_NAO_ENCONTRADO');
    const negado = await pedir({
      method: 'POST',
      url: '/modelos-de-checklist',
      payload: { nome: 'X', uf: 'MT', requisitoIds: ['cpf'] },
    });
    expect(negado.statusCode).toBe(403);
    expect((await pedir({ url: '/modelos-de-checklist/x' })).statusCode).toBe(404);
  });
});

describe('checklist próprio da ficha', () => {
  const ids = (ficha: ReturnType<typeof FichaDetalheSchema.parse>) =>
    ficha.checklist.itens.map((i) => i.id);

  it('GET /fichas/:id traz o checklist da ficha (seed de MT) e o progresso segue ele', async () => {
    const { pedir } = await montar();
    const ficha = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(ids(ficha)).toEqual([
      'cpf',
      'identidade',
      'comprovante-residencia',
      'caf',
      'comprovante-terra',
      'car',
      'consulta-embargo',
    ]);
    expect(ficha.checklist.modeloId).toBe('mt-documentos-basicos');
    expect(ficha.checklist.historico[0]).toMatchObject({
      tipo: 'modelo-aplicado',
      autor: 'sistema',
    });
    expect(ficha.progresso).toBe(57);
    expect(ficha.proximoPasso?.id).toBe('car');
  });

  it('POST /fichas já cria a ficha com o checklist montado; requisito inativo não entra', async () => {
    const { pedir } = await montar();
    await pedir(
      { method: 'PUT', url: '/requisitos/car/situacao', payload: { situacao: 'inativo' } },
      'gestora',
    );
    const r = await pedir({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'Nova Família',
        telefone: '65999990099',
        municipio: 'Cáceres',
        uf: 'MT',
      },
    });
    const ficha = FichaDetalheSchema.parse(r.json());
    expect(ids(ficha)).toHaveLength(6);
    expect(ids(ficha)).not.toContain('car');
    // a ficha que já existia não muda
    const antiga = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(ids(antiga)).toContain('car');
  });

  it('regra de aplicabilidade: arrendatário recebe contrato e anuência ao informar a posse', async () => {
    const { pedir } = await montar();
    const criar = async (nome: string) => {
      const r = await pedir(
        {
          method: 'POST',
          url: '/requisitos',
          payload: {
            nome,
            nomeSimples: nome,
            camada: 3,
            linkDeReferencia: 'https://www.gov.br/incra/pt-br',
            regras: [{ tiposDePosse: ['arrendada'] }],
          },
        },
        'gestora',
      );
      return RequisitoSchema.parse(r.json()).id;
    };
    const contrato = await criar('Contrato de arrendamento');
    const anuencia = await criar('Anuência do dono');
    await pedir(
      {
        method: 'PUT',
        url: '/modelos-de-checklist/mt-documentos-basicos',
        payload: {
          requisitoIds: [
            'cpf',
            'identidade',
            'comprovante-residencia',
            'caf',
            'comprovante-terra',
            'car',
            'consulta-embargo',
            contrato,
            anuencia,
          ],
        },
      },
      'gestora',
    );
    const criada = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'POST',
          url: '/fichas',
          payload: {
            nomeResponsavel: 'Rita',
            telefone: '65999990055',
            municipio: 'Poconé',
            uf: 'MT',
          },
        })
      ).json(),
    );
    expect(ids(criada)).toHaveLength(7);

    const arrendatario = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'PUT',
          url: `/fichas/${criada.id}/dados/tipoDePosse`,
          payload: { valor: 'arrendada' },
        })
      ).json(),
    );
    expect(ids(arrendatario)).toEqual(expect.arrayContaining([contrato, anuencia]));
    expect(arrendatario.checklist.historico.at(-1)).toMatchObject({
      tipo: 'modelo-aplicado',
      itens: [contrato, anuencia],
      autor: 'tecnico-exemplo',
    });
  });

  it('linhaDeCredito é um dado cadastral do perfil', async () => {
    const { pedir } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/dados/linhaDeCredito',
      payload: { valor: 'Pronaf-Custeio' },
    });
    expect(FichaDetalheSchema.parse(r.json()).dadosCadastrais.linhaDeCredito?.valor).toBe(
      'pronaf-custeio',
    );
  });

  it('simula a montagem sem alterar a ficha e recusa uma confirmação desatualizada', async () => {
    const { pedir } = await montar();
    const url = '/fichas/demo-1/checklist/montagem';
    const antes = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    const { id } = RequisitoSchema.parse(
      (
        await pedir(
          {
            method: 'POST',
            url: '/requisitos',
            payload: {
              nome: 'Requisito de teste',
              nomeSimples: 'o requisito de teste',
              camada: 1,
              linkDeReferencia: 'https://example.org/norma',
            },
          },
          'gestora',
        )
      ).json(),
    );
    const modelo = ModeloDeChecklistSchema.parse(
      (
        await pedir(
          {
            method: 'POST',
            url: '/modelos-de-checklist',
            payload: { nome: 'Modelo de teste', uf: 'MT', requisitoIds: [id] },
          },
          'gestora',
        )
      ).json(),
    );
    const simulado = await pedir({
      method: 'POST',
      url,
      payload: { simular: true, modeloId: modelo.id },
    });
    expect(simulado.statusCode).toBe(200);
    expect(ids(FichaDetalheSchema.parse(simulado.json()))).toContain(id);
    expect(FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json())).toEqual(
      antes,
    );
    const desatualizado = await pedir({
      method: 'POST',
      url,
      payload: { itensPrevistos: ['antigo'] },
    });
    expect(desatualizado.statusCode).toBe(409);
    expect(ErroSchema.parse(desatualizado.json()).codigo).toBe('PREVISAO_DESATUALIZADA');
    const confirmada = await pedir({
      method: 'POST',
      url,
      payload: { modeloId: modelo.id, itensPrevistos: [id], modeloPrevisto: modelo.id },
    });
    expect(confirmada.statusCode).toBe(200);
    expect(ids(FichaDetalheSchema.parse(confirmada.json()))).toContain(id);
  });

  it('prevê aplicabilidade somente nas fichas visíveis com o perfil correspondente', async () => {
    const { pedir } = await montar();
    const resposta = await pedir({
      method: 'POST',
      url: '/requisitos/previsao-de-aplicabilidade',
      payload: { regras: [{ municipios: ['Poconé', 'Nossa Senhora do Livramento'] }] },
    });
    expect(resposta.statusCode).toBe(200);
    const previsao = PrevisaoDeAplicabilidadeSchema.parse(resposta.json());
    expect(previsao.passamAAtender.map(({ id }) => id)).toEqual(['demo-1']);
    expect(previsao.deixamDeAtender).toEqual([]);
  });

  it('POST .../checklist/montagem completa o checklist; modelo inexistente → 404', async () => {
    const { pedir } = await montar();
    const ok = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/checklist/montagem',
      payload: {},
    });
    expect(ok.statusCode).toBe(200);
    expect(ids(FichaDetalheSchema.parse(ok.json()))).toHaveLength(7);
    const semCorpo = await pedir({ method: 'POST', url: '/fichas/demo-1/checklist/montagem' });
    expect(semCorpo.statusCode).toBe(200);
    const naoAchou = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/checklist/montagem',
      payload: { modeloId: 'x' },
    });
    expect(ErroSchema.parse(naoAchou.json()).codigo).toBe('MODELO_NAO_ENCONTRADO');
  });

  it('acrescenta item do catálogo e item avulso; tudo vai para o histórico', async () => {
    const { pedir } = await montar();
    const criado = RequisitoSchema.parse(
      (
        await pedir(
          {
            method: 'POST',
            url: '/requisitos',
            payload: {
              nome: 'Laudo',
              nomeSimples: 'o laudo',
              camada: 4,
              linkDeReferencia: 'https://www.car.gov.br/',
            },
          },
          'gestora',
        )
      ).json(),
    );
    const a = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/checklist/itens',
      payload: { requisitoId: criado.id },
    });
    expect(a.statusCode).toBe(201);
    const b = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/checklist/itens',
      payload: { nome: 'Declaração do banco', nomeSimples: 'o papel do banco', camada: 2 },
    });
    const ficha = FichaDetalheSchema.parse(b.json());
    expect(ids(ficha)).toHaveLength(9);
    expect(ficha.checklist.itens.find((i) => i.nome === 'Declaração do banco')).toMatchObject({
      origem: 'intermediario',
      requisitoId: null,
      linkDeReferencia: null,
    });
    expect(ficha.checklist.historico.slice(-2).map((e) => e.tipo)).toEqual([
      'item-acrescentado',
      'item-acrescentado',
    ]);
    const repetido = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/checklist/itens',
      payload: { requisitoId: criado.id },
    });
    expect(ErroSchema.parse(repetido.json()).codigo).toBe('ITEM_JA_NO_CHECKLIST');
    const inexistente = await pedir({
      method: 'POST',
      url: '/fichas/demo-1/checklist/itens',
      payload: { requisitoId: 'fantasma' },
    });
    expect(inexistente.statusCode).toBe(404);
  });

  it('dispensa com motivo, reativa e altera um item só nesta ficha', async () => {
    const { pedir } = await montar();
    const sem = await pedir({
      method: 'PUT',
      url: '/fichas/demo-1/checklist/itens/car/dispensa',
      payload: { motivo: ' ' },
    });
    expect(sem.statusCode).toBe(422);
    expect(ErroSchema.parse(sem.json()).codigo).toBe('MOTIVO_OBRIGATORIO');

    const dispensado = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'PUT',
          url: '/fichas/demo-1/checklist/itens/comprovante-terra/dispensa',
          payload: { motivo: 'Terra de assentamento: o INCRA já atesta' },
        })
      ).json(),
    );
    expect(
      dispensado.checklist.itens.find((i) => i.id === 'comprovante-terra')?.dispensa,
    ).toMatchObject({
      motivo: 'Terra de assentamento: o INCRA já atesta',
      por: 'tecnico-exemplo',
    });
    expect(dispensado.proximoPasso?.id).toBe('car');
    expect(dispensado.progresso).toBe(67);

    const alterado = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'PUT',
          url: '/fichas/demo-1/checklist/itens/car',
          payload: { nomeSimples: 'o CAR da propriedade', validadeEmDias: 365 },
        })
      ).json(),
    );
    expect(alterado.checklist.itens.find((i) => i.id === 'car')).toMatchObject({
      nomeSimples: 'o CAR da propriedade',
      validadeEmDias: 365,
    });
    // o catálogo não mudou
    const car = RequisitoSchema.parse((await pedir({ url: '/requisitos/car' })).json());
    expect(car.validadeEmDias).toBeNull();

    const reativado = FichaDetalheSchema.parse(
      (
        await pedir({
          method: 'DELETE',
          url: '/fichas/demo-1/checklist/itens/comprovante-terra/dispensa',
        })
      ).json(),
    );
    expect(
      reativado.checklist.itens.find((i) => i.id === 'comprovante-terra')?.dispensa,
    ).toBeNull();
    expect(reativado.progresso).toBe(57);
    expect(reativado.checklist.historico.map((e) => e.tipo).slice(-3)).toEqual([
      'item-dispensado',
      'item-alterado',
      'item-reativado',
    ]);
    const jaAtivo = await pedir({
      method: 'DELETE',
      url: '/fichas/demo-1/checklist/itens/cpf/dispensa',
    });
    expect(ErroSchema.parse(jaAtivo.json()).codigo).toBe('ITEM_NAO_DISPENSADO');
  });

  it('item inexistente → 404 ITEM_NAO_ENCONTRADO', async () => {
    const { pedir } = await montar();
    for (const r of [
      await pedir({
        method: 'PUT',
        url: '/fichas/demo-1/checklist/itens/passaporte',
        payload: { nome: 'x' },
      }),
      await pedir({
        method: 'PUT',
        url: '/fichas/demo-1/documentos/passaporte',
        payload: { situacao: 'enviado' },
      }),
    ]) {
      expect(r.statusCode).toBe(404);
      expect(ErroSchema.parse(r.json()).codigo).toBe('ITEM_NAO_ENCONTRADO');
    }
  });

  it('visibilidade por instituição: ficha de outra instituição responde 404 em todas as rotas do checklist', async () => {
    const { pedir } = await montar();
    const rotas = [
      ['POST', '/fichas/demo-1/checklist/montagem', {}],
      ['POST', '/fichas/demo-1/checklist/itens', { requisitoId: 'cpf' }],
      ['PUT', '/fichas/demo-1/checklist/itens/cpf', { nome: 'x' }],
      ['PUT', '/fichas/demo-1/checklist/itens/cpf/dispensa', { motivo: 'x' }],
      ['DELETE', '/fichas/demo-1/checklist/itens/cpf/dispensa', undefined],
      ['PUT', '/fichas/demo-1/documentos/cpf', { situacao: 'enviado' }],
    ] as const;
    for (const [method, url, payload] of rotas) {
      const r = await pedir({ method, url, ...(payload ? { payload } : {}) }, 'empaer');
      expect([method, url, r.statusCode]).toEqual([method, url, 404]);
      expect(ErroSchema.parse(r.json()).codigo).toBe('FICHA_NAO_ENCONTRADA');
    }
  });

  it('rotas do catálogo e do checklist exigem sessão', async () => {
    const { app } = await montar();
    for (const url of ['/requisitos', '/modelos-de-checklist', '/requisitos/cpf']) {
      expect((await app.inject({ url })).statusCode).toBe(401);
    }
    const r = await app.inject({
      method: 'POST',
      url: '/fichas/demo-1/checklist/montagem',
      payload: {},
    });
    expect(r.statusCode).toBe(401);
  });

  it('o aviso ao agricultor segue o checklist da ficha (item dispensado não é cobrado)', async () => {
    const { pedir, mensageiro } = await montar();
    await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-2/checklist/itens/identidade/dispensa',
        payload: { motivo: 'Já entregue ao banco' },
      },
      'empaer',
    );
    await pedir(
      {
        method: 'PUT',
        url: '/fichas/demo-2/documentos/comprovante-residencia',
        payload: { situacao: 'conferido' },
      },
      'empaer',
    );
    expect(mensageiro.enviadas.at(-1)?.texto).toContain('CAF');
    expect(mensageiro.enviadas.at(-1)?.texto).not.toContain('RG');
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
    const doc = corpo.ficha.checklist.itens.find((i) => i.id === 'consulta-embargo');
    expect(doc?.situacao).toBe('irregular');
    expect(doc?.observacao).toContain('569404-E');
    expect(r.body).not.toContain('52998224725');
  });

  it('sem embargo: conferido', async () => {
    const { pedir } = await montar({ consultaDeEmbargos: new ConsultaDeEmbargosFixa() });
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
    expect(ChecagemDeEmbargoSchema.parse(r.json()).situacao).toBe('conferido');
  });

  it('ficha fictícia sem CPF → 422 CPF_NAO_INFORMADO', async () => {
    const { pedir } = await montar({ consultaDeEmbargos: comEmbargo });
    const r = await pedir({ method: 'POST', url: '/fichas/demo-2/checagens/embargo' }, 'empaer');
    expect(r.statusCode).toBe(422);
    expect(ErroSchema.parse(r.json()).codigo).toBe('CPF_NAO_INFORMADO');
  });

  it('ficha real (não fictícia) → 403 CHECAGEM_SO_FICHA_FICTICIA, sem consultar', async () => {
    const consulta = new ConsultaDeEmbargosFixa();
    const { pedir } = await montar({ consultaDeEmbargos: consulta });
    const criada = await pedir({
      method: 'POST',
      url: '/fichas',
      payload: {
        nomeResponsavel: 'Sem Cpf',
        telefone: '65999990077',
        cpf: '11144477735',
        municipio: 'Cáceres',
        uf: 'MT',
      },
    });
    const { id } = FichaDetalheSchema.parse(criada.json());
    const r = await pedir({ method: 'POST', url: `/fichas/${id}/checagens/embargo` });
    expect(r.statusCode).toBe(403);
    expect(ErroSchema.parse(r.json()).codigo).toBe('CHECAGEM_SO_FICHA_FICTICIA');
    expect(consulta.consultas).toEqual([]);
    // Recusada pela política: a trilha não ganha um "alterou" falso.
    const trilha = AcessosDaFichaSchema.parse(
      (await pedir({ url: `/fichas/${id}/acessos` }, 'gestora')).json(),
    );
    expect(trilha.itens.filter((a) => a.acao === 'alterou')).toEqual([]);
  });

  it('desligada (padrão sem EMBARGOS_CHECAGEM) → 403 CHECAGEM_DE_EMBARGO_DESLIGADA', async () => {
    const { pedir } = await montar({
      consultaDeEmbargos: comEmbargo,
      politicaDeEmbargo: new PoliticaDeEmbargoDeDemonstracao(configDosEmbargos({}).checagemLigada),
    });
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
    expect(r.statusCode).toBe(403);
    expect(ErroSchema.parse(r.json()).codigo).toBe('CHECAGEM_DE_EMBARGO_DESLIGADA');
    const trilha = AcessosDaFichaSchema.parse(
      (await pedir({ url: '/fichas/demo-1/acessos' }, 'gestora')).json(),
    );
    expect(trilha.itens.filter((a) => a.acao === 'alterou')).toEqual([]);
  });

  it.each(['lixo', '', '2099-01-01'])(
    'base com data %j → 503 BASE_DE_EMBARGOS_INDISPONIVEL, nunca conferido',
    async (data) => {
      const pasta = await mkdtemp(join(tmpdir(), 'produdoc-api-embargos-'));
      try {
        const caminho = join(pasta, 'base.json');
        await writeFile(
          caminho,
          JSON.stringify({ versao: 1, dataDaBase: data, geradaEm: '', termos: [] }),
        );
        const { pedir } = await montar({
          consultaDeEmbargos: new ConsultaDeEmbargosEmArquivo(caminho, {
            idadeMaximaDias: 30,
            agora: () => new Date('2026-11-28T12:00:00Z'),
          }),
        });
        const antes = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
        const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
        expect(r.statusCode).toBe(503);
        expect(ErroSchema.parse(r.json()).codigo).toBe('BASE_DE_EMBARGOS_INDISPONIVEL');
        const depois = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
        expect(depois.checklist.itens.find((d) => d.id === 'consulta-embargo')).toEqual(
          antes.checklist.itens.find((d) => d.id === 'consulta-embargo'),
        );
        // O 503 não alterou nada: a trilha não ganha "alterou".
        const trilha = AcessosDaFichaSchema.parse(
          (await pedir({ url: '/fichas/demo-1/acessos' }, 'gestora')).json(),
        );
        expect(trilha.itens.filter((a) => a.acao === 'alterou')).toEqual([]);
      } finally {
        await rm(pasta, { recursive: true, force: true });
      }
    },
  );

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

  it('base não carregada → 503 BASE_DE_EMBARGOS_INDISPONIVEL (caminho temporário, sem depender da máquina)', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'produdoc-api-embargos-'));
    try {
      const { pedir } = await montar({
        consultaDeEmbargos: new ConsultaDeEmbargosEmArquivo(join(pasta, 'inexistente.json')),
      });
      const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
      expect(r.statusCode).toBe(503);
      expect(ErroSchema.parse(r.json()).codigo).toBe('BASE_DE_EMBARGOS_INDISPONIVEL');
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  it('base velha demais → 503 BASE_DE_EMBARGOS_DESATUALIZADA, nunca conferido', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'produdoc-api-embargos-'));
    try {
      const caminho = join(pasta, 'base.json');
      await writeFile(
        caminho,
        JSON.stringify({ versao: 1, dataDaBase: '2026-01-01', geradaEm: '', termos: [] }),
      );
      const { pedir } = await montar({
        consultaDeEmbargos: new ConsultaDeEmbargosEmArquivo(caminho, {
          idadeMaximaDias: 30,
          agora: () => new Date('2026-11-28T12:00:00Z'),
        }),
      });
      const r = await pedir({ method: 'POST', url: '/fichas/demo-1/checagens/embargo' });
      expect(r.statusCode).toBe(503);
      expect(ErroSchema.parse(r.json()).codigo).toBe('BASE_DE_EMBARGOS_DESATUALIZADA');
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  });

  it('SemConsentimentoRegistrado responde sempre false', async () => {
    const { SemConsentimentoRegistrado } =
      await import('../src/adaptadores/saida/sem-consentimento-registrado');
    expect(await new SemConsentimentoRegistrado().registrado()).toBe(false);
  });
});

const SEGREDO_DO_WEBHOOK = 'segredo-de-teste';

/** Requisição do webhook da Evolution com uma mensagem de texto ou de áudio. */
const webhookDe = (telefone: string, id: string, texto?: string): InjectOptions => ({
  method: 'POST',
  url: '/webhooks/whatsapp',
  headers: { 'x-webhook-secret': SEGREDO_DO_WEBHOOK },
  payload: {
    event: 'messages.upsert',
    instance: 'produdoc',
    data: {
      key: { remoteJid: `${telefone}@s.whatsapp.net`, fromMe: false, id },
      message: texto === undefined ? { audioMessage: {} } : { conversation: texto },
    },
  },
});

describe('linha do tempo da ficha (#21)', () => {
  it('traz mensagens recebidas (texto e transcrição) e enviadas, mudanças de documento e de campo, com autor e data', async () => {
    const { pedir, entregar } = await montar();
    await entregar('MSG1', 'Bom dia');
    await entregar('MSG2');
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
    const { pedir, entregar } = await montar();
    const antes = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(antes.aguardandoResposta).toBe(false);

    await entregar('MSG3', 'socorro');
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

  it('a mensagem do técnico pausa o bot, e POST /fichas/:id/bot/retomar o devolve (#124)', async () => {
    const { pedir } = await montar();
    const url = '/fichas/demo-1/mensagens';
    const enviada = await pedir({ method: 'POST', url, payload: { texto: 'Oi!' } });
    expect(FichaDetalheSchema.parse(enviada.json()).botPausadoAte).toEqual(expect.any(String));
    const r = await pedir({ method: 'POST', url: '/fichas/demo-1/bot/retomar' });
    expect(r.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(r.json()).botPausadoAte).toBeNull();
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
      const { pedir, entregar } = await montar();
      await entregar('MSG-CPF', 'meu cpf é 529.982.247-25 ou 52998224725');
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
  it('a mesma entrega duas vezes não duplica a mensagem na linha do tempo', async () => {
    const { pedir, entregar, mensageiro } = await montar();
    expect((await entregar('MSG7', 'oi')).statusCode).toBe(200);
    expect((await entregar('MSG7', 'oi')).statusCode).toBe(200);
    const eventos = FichaDetalheSchema.parse(
      (await pedir({ url: '/fichas/demo-1' })).json(),
    ).eventos;
    expect(eventos.filter((e) => e.tipo === 'mensagem-recebida' && e.texto === 'oi')).toHaveLength(
      1,
    );
    expect(mensageiro.enviadas).toHaveLength(1);
  });

  it('se o envio da resposta do bot falhar, a mensagem fica guardada', async () => {
    const { pedir, entregar, mensageiro } = await montar();
    mensageiro.enviarTexto = () => Promise.reject(new Error('Evolution fora do ar'));
    expect((await entregar('MSG8', 'socorro')).statusCode).toBe(200);
    const ficha = FichaDetalheSchema.parse((await pedir({ url: '/fichas/demo-1' })).json());
    expect(ficha.aguardandoResposta).toBe(true);
    expect(ficha.eventos.at(-1)).toMatchObject({ tipo: 'mensagem-recebida', texto: 'socorro' });
  });
});

describe('configDosEmbargos', () => {
  it('padrões: desligada, 30 dias, 60 minutos', () => {
    expect(configDosEmbargos({})).toEqual({
      checagemLigada: false,
      idadeMaximaDias: 30,
      recargaMinutos: 60,
      avisos: [],
    });
  });

  it('só "sim" liga a checagem', () => {
    expect(configDosEmbargos({ EMBARGOS_CHECAGEM: 'sim' }).checagemLigada).toBe(true);
    expect(configDosEmbargos({ EMBARGOS_CHECAGEM: 'true' }).checagemLigada).toBe(false);
  });

  it.each(['0', '-5', 'abc', '1.5', ' '])(
    'recarga/idade inválida %j cai no padrão com aviso',
    (v) => {
      const c = configDosEmbargos({ EMBARGOS_RECARGA_MINUTOS: v, EMBARGOS_IDADE_MAXIMA_DIAS: v });
      expect(c.recargaMinutos).toBe(60);
      expect(c.idadeMaximaDias).toBe(30);
      expect(c.avisos).toHaveLength(2);
    },
  );

  it('valores válidos são usados', () => {
    const c = configDosEmbargos({ EMBARGOS_RECARGA_MINUTOS: '5', EMBARGOS_IDADE_MAXIMA_DIAS: '7' });
    expect([c.recargaMinutos, c.idadeMaximaDias, c.avisos]).toEqual([5, 7, []]);
  });
});

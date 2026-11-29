import {
  BuscaDeUnidadesFalsa,
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  MensageiroEspiao,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUnidadesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import { CarregarCatalogoInicial, type UnidadeEncontrada } from '@produdoc/aplicacao';
import {
  ErroSchema,
  IndicacaoDeUnidadesSchema,
  ListaDeUnidadesSchema,
  ResultadoDaBuscaExternaSchema,
  SessaoSchema,
  SituacaoDaUnidadeSchema,
  TipoDeContatoSchema,
  UnidadeDeAtendimentoSchema,
} from '@produdoc/contratos';
import { SITUACOES_DA_UNIDADE, TIPOS_DE_CONTATO } from '@produdoc/dominio';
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
} as const;
type Quem = keyof typeof EMAILS;

/** Unidade fictícia de teste: unidade real só entra com fonte e verificação humana. */
const UNIDADE = {
  nome: 'Escritório de teste',
  instituicao: 'Órgão de teste',
  servicos: [{ requisitoId: 'caf', descricao: 'Emissão do CAF' }],
  municipiosAtendidos: ['pocone'],
  endereco: { logradouro: 'Rua de teste, 1', municipio: 'Poconé' },
  fonte: 'https://www.gov.br/',
};

/** `demo-1` é de Poconé (MT, município confirmado), visível à cooperativa; a gestora é administradora. */
const montar = async (busca = new BuscaDeUnidadesFalsa([], null)) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const requisitos = new RepositorioDeRequisitosEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const unidades = new RepositorioDeUnidadesEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  const agora = new Date('2026-11-28T12:00:00Z');
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(agora)).executar();
  await carregarDadosFicticios(repositorio, requisitos, agora);
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app } = montarApp({
    repositorio,
    requisitos,
    usuarios,
    unidades,
    buscaDeUnidades: busca,
    cifrador,
    mensageiro: new MensageiroEspiao(),
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(new Date('2026-11-29T12:00:00Z')),
    log: false,
  });
  const tokens = new Map<Quem, string>();
  const pedir = async (opcoes: InjectOptions, quem: Quem = 'gestora') => {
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
  const cadastrar = async (dados: object = UNIDADE) => {
    const r = await pedir({ method: 'POST', url: '/unidades-de-atendimento', payload: dados });
    expect(r.statusCode).toBe(201);
    return UnidadeDeAtendimentoSchema.parse(r.json());
  };
  const publicar = (id: string) =>
    pedir({ method: 'POST', url: `/unidades-de-atendimento/${id}/publicacao` });
  const indicarCaf = async (quem: Quem = 'tecnica') => {
    const r = await pedir(
      { url: '/fichas/demo-1/checklist/itens/caf/unidades-de-atendimento' },
      quem,
    );
    expect(r.statusCode).toBe(200);
    return IndicacaoDeUnidadesSchema.parse(r.json());
  };
  return { pedir, cadastrar, publicar, indicarCaf };
};

const erro = (r: { statusCode: number; json: () => unknown }) => [
  r.statusCode,
  ErroSchema.parse(r.json()).codigo,
];

describe('unidades de atendimento (#55)', () => {
  it('enums do contrato e do domínio estão em sincronia', () => {
    expect(SituacaoDaUnidadeSchema.options).toEqual([...SITUACOES_DA_UNIDADE]);
    expect(TipoDeContatoSchema.options).toEqual([...TIPOS_DE_CONTATO]);
  });

  it('administrador cadastra a verificar; qualquer intermediário lê; técnica não escreve', async () => {
    const { pedir, cadastrar } = await montar();
    const u = await cadastrar();
    expect(u).toMatchObject({
      situacao: 'a-verificar',
      municipiosAtendidos: ['Poconé'],
      contatos: [],
      atendimentoRemoto: false,
      agendamento: null,
      coordenadas: null,
      verificacao: null,
      origem: { tipo: 'cadastro' },
    });
    const lista = ListaDeUnidadesSchema.parse(
      (await pedir({ url: '/unidades-de-atendimento?requisitoId=caf' }, 'tecnica')).json(),
    );
    expect(lista.itens.map((i) => i.id)).toEqual([u.id]);
    const consulta = await pedir({ url: `/unidades-de-atendimento/${u.id}` }, 'tecnica');
    expect(UnidadeDeAtendimentoSchema.parse(consulta.json()).id).toBe(u.id);
    expect(
      erro(
        await pedir(
          { method: 'POST', url: '/unidades-de-atendimento', payload: UNIDADE },
          'tecnica',
        ),
      ),
    ).toEqual([403, 'ACESSO_NEGADO']);
    expect(erro(await pedir({ url: '/unidades-de-atendimento/nada' }))).toEqual([
      404,
      'UNIDADE_NAO_ENCONTRADA',
    ]);
  });

  it('recusa unidade sem fonte, fora de MT ou com requisito inexistente', async () => {
    const { pedir } = await montar();
    const post = (payload: object) =>
      pedir({ method: 'POST', url: '/unidades-de-atendimento', payload });
    expect(erro(await post({ ...UNIDADE, fonte: '' }))).toEqual([422, 'FONTE_OBRIGATORIA']);
    expect(erro(await post({ ...UNIDADE, municipiosAtendidos: ['Goiânia'] }))).toEqual([
      422,
      'MUNICIPIO_INVALIDO',
    ]);
    expect(
      erro(await post({ ...UNIDADE, servicos: [{ requisitoId: 'nada', descricao: 'x' }] })),
    ).toEqual([404, 'REQUISITO_NAO_ENCONTRADO']);
    expect(erro(await post({ ...UNIDADE, fonte: undefined }))).toEqual([422, 'ENTRADA_INVALIDA']);
  });

  it('só a unidade publicada é indicada, com serviço, endereço, contato, fonte e proximidade', async () => {
    const { pedir, cadastrar, publicar, indicarCaf } = await montar();
    const u = await cadastrar({
      ...UNIDADE,
      contatos: [{ tipo: 'telefone', valor: '(65) 0000-0000' }],
      agendamento: 'Por telefone',
      coordenadas: { latitude: -16.25, longitude: -56.62 },
    });
    expect(await indicarCaf()).toEqual({
      tipo: 'sem-unidade',
      requisitoId: 'caf',
      encaminhamento: 'humano',
    });
    const publicada = UnidadeDeAtendimentoSchema.parse((await publicar(u.id)).json());
    expect(publicada.verificacao).toEqual({
      por: expect.any(String),
      em: '2026-11-29T12:00:00.000Z',
    });
    expect(erro(await publicar(u.id))).toEqual([422, 'UNIDADE_NAO_ESTA_A_VERIFICAR']);
    expect(await indicarCaf()).toEqual({
      tipo: 'unidades',
      requisitoId: 'caf',
      municipio: 'Poconé',
      haOpcaoLocal: true,
      proximidade: 'calculada',
      referencia: {
        descricao: 'sede municipal de Poconé',
        fonte: expect.stringMatching(/^https:/),
      },
      opcoes: [
        {
          unidadeId: u.id,
          nome: 'Escritório de teste',
          instituicao: 'Órgão de teste',
          servico: 'Emissão do CAF',
          endereco: UNIDADE.endereco,
          contatos: [{ tipo: 'telefone', valor: '(65) 0000-0000' }],
          atendimentoRemoto: false,
          agendamento: 'Por telefone',
          fonte: 'https://www.gov.br/',
          verificadaEm: '2026-11-29T12:00:00.000Z',
          atendeOMunicipio: true,
          distancia: { km: 2, tipo: 'linha-reta', referencia: 'sede municipal de Poconé' },
        },
      ],
    });
    const atualizada = await pedir({
      method: 'PUT',
      url: `/unidades-de-atendimento/${u.id}`,
      payload: { ...UNIDADE, atendimentoRemoto: true },
    });
    expect(UnidadeDeAtendimentoSchema.parse(atualizada.json())).toMatchObject({
      situacao: 'a-verificar',
      atendimentoRemoto: true,
      verificacao: null,
    });
    expect((await indicarCaf()).tipo).toBe('sem-unidade');
  });

  it('retirada tira a unidade das indicações e exige motivo', async () => {
    const { pedir, cadastrar, publicar, indicarCaf } = await montar();
    const u = await cadastrar();
    await publicar(u.id);
    expect((await indicarCaf()).tipo).toBe('unidades');
    const retirar = (motivo: string) =>
      pedir({
        method: 'POST',
        url: `/unidades-de-atendimento/${u.id}/retirada`,
        payload: { motivo },
      });
    expect(erro(await retirar(' '))).toEqual([422, 'MOTIVO_OBRIGATORIO']);
    const r = UnidadeDeAtendimentoSchema.parse((await retirar('Fechou')).json());
    expect(r.retirada).toMatchObject({ motivo: 'Fechou' });
    expect((await indicarCaf()).tipo).toBe('sem-unidade');
    expect(erro(await retirar('de novo'))).toEqual([422, 'UNIDADE_RETIRADA']);
  });

  it('sem unidade no município, as alternativas vêm sem fingir que atendem', async () => {
    const { cadastrar, publicar, indicarCaf } = await montar();
    const u = await cadastrar({
      ...UNIDADE,
      municipiosAtendidos: ['Várzea Grande'],
      endereco: { logradouro: 'Rua', municipio: 'Várzea Grande' },
    });
    await publicar(u.id);
    expect(await indicarCaf()).toMatchObject({
      tipo: 'unidades',
      haOpcaoLocal: false,
      proximidade: 'nao-calculada',
      opcoes: [{ unidadeId: u.id, atendeOMunicipio: false, distancia: null }],
    });
  });

  it('item inexistente e ficha de outra instituição dão erro', async () => {
    const { pedir } = await montar();
    expect(
      erro(await pedir({ url: '/fichas/demo-1/checklist/itens/nada/unidades-de-atendimento' })),
    ).toEqual([404, 'ITEM_NAO_ENCONTRADO']);
    expect(
      erro(await pedir({ url: '/fichas/nada/checklist/itens/caf/unidades-de-atendimento' })),
    ).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
  });

  describe('busca em fonte externa', () => {
    const encontrada: UnidadeEncontrada = {
      nome: 'Encontrada na fonte',
      instituicao: 'Órgão de teste',
      servico: 'CAF',
      municipiosAtendidos: ['Poconé'],
      endereco: { logradouro: 'Rua', municipio: 'Poconé' },
      contatos: [],
      atendimentoRemoto: false,
      fonte: 'https://exemplo.org/unidade',
    };
    const buscar = (pedir: Awaited<ReturnType<typeof montar>>['pedir'], quem: Quem = 'gestora') =>
      pedir(
        {
          method: 'POST',
          url: '/unidades-de-atendimento/busca-externa',
          payload: { requisitoId: 'caf', municipio: 'Poconé' },
        },
        quem,
      );

    it('sem provedor adotado, não consulta nada', async () => {
      const { pedir } = await montar();
      const r = await buscar(pedir);
      expect(r.statusCode).toBe(200);
      expect(ResultadoDaBuscaExternaSchema.parse(r.json())).toEqual({ tipo: 'nao-configurada' });
      expect(erro(await buscar(pedir, 'tecnica'))).toEqual([403, 'ACESSO_NEGADO']);
    });

    it('resultado novo fica a verificar com origem e data, sem virar indicação', async () => {
      const { pedir, indicarCaf } = await montar(new BuscaDeUnidadesFalsa([encontrada]));
      const r = ResultadoDaBuscaExternaSchema.parse((await buscar(pedir)).json());
      expect(r).toMatchObject({
        tipo: 'concluida',
        provedor: 'provedor de teste',
        consultadaEm: '2026-11-29T12:00:00.000Z',
        repetidas: 0,
        invalidas: 0,
        novas: [
          {
            situacao: 'a-verificar',
            origem: {
              tipo: 'busca-externa',
              provedor: 'provedor de teste',
              consultadaEm: '2026-11-29T12:00:00.000Z',
            },
          },
        ],
      });
      expect((await indicarCaf()).tipo).toBe('sem-unidade');
    });

    it('fonte indisponível preserva o catálogo revisado', async () => {
      const { pedir, cadastrar, publicar, indicarCaf } = await montar(
        new BuscaDeUnidadesFalsa(new Error('fora do ar')),
      );
      const u = await cadastrar();
      await publicar(u.id);
      const r = ResultadoDaBuscaExternaSchema.parse((await buscar(pedir)).json());
      expect(r).toEqual({ tipo: 'indisponivel', provedor: 'provedor de teste' });
      const lista = ListaDeUnidadesSchema.parse(
        (await pedir({ url: '/unidades-de-atendimento' })).json(),
      );
      expect(lista.itens.map((i) => [i.id, i.situacao])).toEqual([[u.id, 'publicada']]);
      expect(await indicarCaf()).toMatchObject({ tipo: 'unidades', opcoes: [{ unidadeId: u.id }] });
    });
  });
});

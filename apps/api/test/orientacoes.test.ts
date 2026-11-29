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
  EstadoDaOrientacaoSchema,
  ListaDeOrientacoesSchema,
  OrientacaoDaPendenciaSchema,
  OrientacaoDeRegularizacaoSchema,
  SessaoSchema,
  TipoDeCanalSchema,
  VersaoHistoricaDaOrientacaoSchema,
} from '@produdoc/contratos';
import { ESTADOS_DA_ORIENTACAO, TIPOS_DE_CANAL } from '@produdoc/dominio';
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

/** Conteúdo fictício de teste: não é orientação real (essa só entra com revisão humana e fonte). */
const CONTEUDO = {
  uf: 'MT',
  finalidade: 'Finalidade de teste.',
  passos: ['Passo de teste.'],
  documentosNecessarios: ['CPF'],
  atendimento: {
    servico: 'Serviço de teste',
    canais: [{ tipo: 'presencial', descricao: 'Balcão de teste' }],
  },
  fonte: 'https://www.gov.br/',
};

/** `demo-1` é de Poconé (MT), visível à cooperativa (técnica e gestora); a gestora é administradora. */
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
  const criar = async (conteudo: object = CONTEUDO, requisitoId = 'caf') => {
    const r = await pedir({
      method: 'POST',
      url: '/orientacoes',
      payload: { requisitoId, conteudo },
    });
    expect(r.statusCode).toBe(201);
    return OrientacaoDeRegularizacaoSchema.parse(r.json());
  };
  const publicar = (id: string, versao: number) =>
    pedir({ method: 'POST', url: `/orientacoes/${id}/publicacao`, payload: { versao } });
  const orientarCaf = async (quem: Quem = 'tecnica') => {
    const r = await pedir({ url: '/fichas/demo-1/checklist/itens/caf/orientacao' }, quem);
    expect(r.statusCode).toBe(200);
    return OrientacaoDaPendenciaSchema.parse(r.json());
  };
  return { pedir, criar, publicar, orientarCaf };
};

const erro = (r: { statusCode: number; json: () => unknown }) => [
  r.statusCode,
  ErroSchema.parse(r.json()).codigo,
];

describe('orientações de regularização (#54)', () => {
  it('enums do contrato e do domínio estão em sincronia', () => {
    expect(EstadoDaOrientacaoSchema.options).toEqual([...ESTADOS_DA_ORIENTACAO]);
    expect(TipoDeCanalSchema.options).toEqual([...TIPOS_DE_CANAL]);
  });

  it('administrador cria rascunho; qualquer intermediário lê; técnica não escreve', async () => {
    const { pedir, criar } = await montar();
    const o = await criar();
    expect(o).toMatchObject({ requisitoId: 'caf', versaoPublicada: null });
    expect(o.versoes[0]).toMatchObject({
      versao: 1,
      estado: 'rascunho',
      revisao: null,
      conteudo: { municipios: null, regras: [], uf: 'MT' },
    });
    const lista = ListaDeOrientacoesSchema.parse(
      (await pedir({ url: '/orientacoes?requisitoId=caf' }, 'tecnica')).json(),
    );
    expect(lista.itens.map((i) => i.id)).toEqual([o.id]);
    expect(
      erro(
        await pedir(
          {
            method: 'POST',
            url: '/orientacoes',
            payload: { requisitoId: 'caf', conteudo: CONTEUDO },
          },
          'tecnica',
        ),
      ),
    ).toEqual([403, 'ACESSO_NEGADO']);
  });

  it('fonte ausente ou inválida é recusada', async () => {
    const { pedir } = await montar();
    const sem = await pedir({
      method: 'POST',
      url: '/orientacoes',
      payload: { requisitoId: 'caf', conteudo: { ...CONTEUDO, fonte: '' } },
    });
    expect(erro(sem)).toEqual([422, 'FONTE_OBRIGATORIA']);
    const invalida = await pedir({
      method: 'POST',
      url: '/orientacoes',
      payload: { requisitoId: 'caf', conteudo: { ...CONTEUDO, fonte: 'site do órgão' } },
    });
    expect(erro(invalida)).toEqual([422, 'FONTE_INVALIDA']);
    const semCampo = await pedir({
      method: 'POST',
      url: '/orientacoes',
      payload: { requisitoId: 'caf', conteudo: { ...CONTEUDO, fonte: undefined } },
    });
    expect(erro(semCampo)).toEqual([422, 'ENTRADA_INVALIDA']);
    expect(
      erro(
        await pedir({
          method: 'POST',
          url: '/orientacoes',
          payload: { requisitoId: 'nada', conteudo: CONTEUDO },
        }),
      ),
    ).toEqual([404, 'REQUISITO_NAO_ENCONTRADO']);
  });

  it('conteúdo não publicado não chega à pendência; publicado chega com a versão', async () => {
    const { criar, publicar, orientarCaf } = await montar();
    const o = await criar();
    expect(await orientarCaf()).toEqual({
      tipo: 'sem-orientacao-confiavel',
      requisitoId: 'caf',
      motivo: 'ausente',
      encaminhamento: 'humano',
    });
    expect(erro(await publicar(o.id, 2))).toEqual([409, 'VERSAO_DESATUALIZADA']);
    const publicada = OrientacaoDeRegularizacaoSchema.parse((await publicar(o.id, 1)).json());
    expect(publicada.versaoPublicada).toBe(1);
    expect(publicada.versoes[0]!.revisao).toEqual({
      por: expect.any(String),
      em: '2026-11-29T12:00:00.000Z',
    });
    expect(await orientarCaf()).toMatchObject({
      tipo: 'orientacao',
      requisitoId: 'caf',
      orientacaoId: o.id,
      versao: { versao: 1, estado: 'publicado', conteudo: { fonte: 'https://www.gov.br/' } },
    });
  });

  it('região incompatível não é usada; município da ficha casa sem acento', async () => {
    const { criar, publicar, orientarCaf } = await montar();
    const outraUf = await criar({ ...CONTEUDO, uf: 'PA' });
    const outroMunicipio = await criar({ ...CONTEUDO, municipios: ['Sinop'] });
    await publicar(outraUf.id, 1);
    await publicar(outroMunicipio.id, 1);
    expect(await orientarCaf()).toMatchObject({
      tipo: 'sem-orientacao-confiavel',
      motivo: 'ausente',
    });
    const pocone = await criar({ ...CONTEUDO, municipios: ['pocone'] });
    await publicar(pocone.id, 1);
    expect(await orientarCaf()).toMatchObject({ tipo: 'orientacao', orientacaoId: pocone.id });
  });

  it('conflito entre orientações igualmente específicas vira encaminhamento humano', async () => {
    const { criar, publicar, orientarCaf } = await montar();
    for (const o of [await criar(), await criar()]) await publicar(o.id, 1);
    expect(await orientarCaf()).toMatchObject({
      tipo: 'sem-orientacao-confiavel',
      motivo: 'conflito',
      encaminhamento: 'humano',
    });
  });

  it('nova versão não muda a publicada; versão histórica continua consultável', async () => {
    const { pedir, criar, publicar, orientarCaf } = await montar();
    const o = await criar();
    await publicar(o.id, 1);
    const rascunho = await pedir({
      method: 'PUT',
      url: `/orientacoes/${o.id}/rascunho`,
      payload: { conteudo: { ...CONTEUDO, finalidade: 'Finalidade revisada.' } },
    });
    expect(
      OrientacaoDeRegularizacaoSchema.parse(rascunho.json()).versoes.map((v) => v.estado),
    ).toEqual(['publicado', 'rascunho']);
    expect(await orientarCaf()).toMatchObject({ versao: { versao: 1 } });
    await publicar(o.id, 2);
    expect(await orientarCaf()).toMatchObject({
      versao: { versao: 2, conteudo: { finalidade: 'Finalidade revisada.' } },
    });
    const v1 = await pedir({ url: `/orientacoes/${o.id}/versoes/1` }, 'tecnica');
    expect(v1.statusCode).toBe(200);
    expect(VersaoHistoricaDaOrientacaoSchema.parse(v1.json())).toMatchObject({
      orientacaoId: o.id,
      requisitoId: 'caf',
      versao: 1,
      estado: 'retirado',
      conteudo: { finalidade: 'Finalidade de teste.' },
      retirada: { motivo: 'Substituída pela versão 2' },
    });
    expect(erro(await pedir({ url: `/orientacoes/${o.id}/versoes/7` }))).toEqual([
      404,
      'VERSAO_NAO_ENCONTRADA',
    ]);
    expect(erro(await pedir({ url: '/orientacoes/nada' }))).toEqual([
      404,
      'ORIENTACAO_NAO_ENCONTRADA',
    ]);
  });

  it('retirar tira do atendimento e exige motivo', async () => {
    const { pedir, criar, publicar, orientarCaf } = await montar();
    const o = await criar();
    await publicar(o.id, 1);
    const retirar = (motivo: string) =>
      pedir({ method: 'POST', url: `/orientacoes/${o.id}/retirada`, payload: { motivo } });
    expect(erro(await retirar(' '))).toEqual([422, 'MOTIVO_OBRIGATORIO']);
    const r = await retirar('Fonte desatualizada');
    expect(OrientacaoDeRegularizacaoSchema.parse(r.json()).versaoPublicada).toBeNull();
    expect(await orientarCaf()).toMatchObject({ tipo: 'sem-orientacao-confiavel' });
    expect(erro(await retirar('de novo'))).toEqual([422, 'SEM_VERSAO_PUBLICADA']);
  });

  it('a orientação da pendência respeita a visibilidade da ficha', async () => {
    const { pedir } = await montar();
    expect(
      erro(await pedir({ url: '/fichas/demo-1/checklist/itens/caf/orientacao' }, 'empaer')),
    ).toEqual([404, 'FICHA_NAO_ENCONTRADA']);
    expect(erro(await pedir({ url: '/fichas/demo-1/checklist/itens/nada/orientacao' }))).toEqual([
      404,
      'ITEM_NAO_ENCONTRADO',
    ]);
  });
});

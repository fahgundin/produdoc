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
  ListaDeFichasSchema,
  SessaoSchema,
  SituacaoDePendenciaSchema,
} from '@produdoc/contratos';
import { SITUACOES_DE_PENDENCIA } from '@produdoc/dominio';
import type { InjectOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { montarApp } from '../src/composicao';
import {
  carregarDadosFicticios,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';

/**
 * Dados fictícios: a técnica da cooperativa vê `demo-1` (Maria, da cooperativa) e `demo-3` (Ana, lead
 * da fila geral, com o CAR irregular). `demo-2` é da Empaer.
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
    relogio: new RelogioFixo(agora),
    log: false,
  });
  const sessao = await app.inject({
    method: 'POST',
    url: '/sessoes',
    payload: { email: 'tecnica@cooperativa-exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
  });
  const { token } = SessaoSchema.parse(sessao.json());
  const pedir = (opcoes: InjectOptions) =>
    app.inject({ ...opcoes, headers: { authorization: `Bearer ${token}` } });
  const fila = async (consulta = '') =>
    ListaDeFichasSchema.parse((await pedir({ url: `/fichas${consulta}` })).json())
      .itens.map((f) => f.id)
      .sort();
  return { pedir, fila, mensageiro };
};

describe('GET /fichas filtrada por pendência', () => {
  it.each([
    ['', ['demo-1', 'demo-3']],
    ['?pendencia=car', ['demo-1', 'demo-3']],
    ['?pendencia=car&situacaoDaPendencia=irregular', ['demo-3']],
    ['?pendencia=cpf', []],
    ['?situacaoDaPendencia=enviado', ['demo-1']],
    ['?pendencia=nao-existe', []],
    ['?pendencia=car&municipio=Pocon%C3%A9', ['demo-1']],
  ])('%s → %o', async (consulta, esperado) => {
    const { fila } = await montar();
    expect(await fila(consulta)).toEqual(esperado);
  });

  it.each(['?situacaoDaPendencia=conferido', '?pendencia='])(
    '%s → 422 ENTRADA_INVALIDA',
    async (consulta) => {
      const { pedir } = await montar();
      const r = await pedir({ url: `/fichas${consulta}` });
      expect(r.statusCode).toBe(422);
      expect(ErroSchema.parse(r.json()).codigo).toBe('ENTRADA_INVALIDA');
    },
  );

  it('o enum do contrato é o do domínio', () => {
    expect(SituacaoDePendenciaSchema.options).toEqual([...SITUACOES_DE_PENDENCIA]);
  });
});

describe('ficha com a prontidão documental', () => {
  it('traz as contagens e, em cada item, órgão emissor e referência', async () => {
    const { pedir } = await montar();
    const corpo: unknown = (await pedir({ url: '/fichas/demo-3' })).json();
    const { checklist } = FichaDetalheSchema.parse(corpo);
    expect(checklist.prontidao).toMatchObject({
      pronta: false,
      exigidos: 7,
      conferidos: 1,
      irregulares: 1,
    });
    expect(checklist.itens.find((i) => i.id === 'car')).toMatchObject({
      camada: 4,
      orgaoEmissor: expect.any(String) as string,
      linkDeReferencia: expect.stringMatching(/^https:/) as string,
    });
  });

  it('resolver a pendência avisa o agricultor do próximo passo e tira a ficha do filtro', async () => {
    const { pedir, fila, mensageiro } = await montar();
    const r = await pedir({
      method: 'PUT',
      url: '/fichas/demo-3/documentos/car',
      payload: { situacao: 'conferido' },
    });
    expect(r.statusCode).toBe(200);
    expect(FichaDetalheSchema.parse(r.json()).checklist.prontidao?.irregulares).toBe(0);
    expect(mensageiro.enviadas.map((m) => m.telefone)).toEqual(['5566999990003']);
    expect(await fila('?pendencia=car')).toEqual(['demo-1']);
  });
});

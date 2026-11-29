import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  OrientacaoDeRegularizacao,
  selecionarOrientacao,
  TAMANHOS_MAXIMOS_DA_ORIENTACAO,
  type ConteudoDaOrientacao,
} from './orientacao';
import type { PerfilDaFicha } from './regra-de-aplicabilidade';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const t2 = new Date('2026-11-30T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const conteudo = (extra: Partial<ConteudoDaOrientacao> = {}): ConteudoDaOrientacao => ({
  uf: 'MT',
  regras: [],
  finalidade: 'Comprovar que a família é agricultora familiar.',
  passos: ['Procure o escritório local.', 'Leve os documentos da lista.'],
  documentosNecessarios: ['CPF', 'Documento com foto'],
  atendimento: {
    servico: 'Emissão do CAF',
    canais: [{ tipo: 'presencial', descricao: 'Escritório municipal' }],
  },
  fonte: 'https://www.gov.br/agricultura/pt-br',
  ...extra,
});

const nova = (extra: Partial<ConteudoDaOrientacao> = {}, id = 'o1', requisitoId = 'caf') =>
  OrientacaoDeRegularizacao.criar({
    id,
    requisitoId,
    conteudo: conteudo(extra),
    por: 'adm-1',
    agora: t0,
  });

const publicada = (extra: Partial<ConteudoDaOrientacao> = {}, id = 'o1', requisitoId = 'caf') => {
  const o = nova(extra, id, requisitoId);
  o.publicar(1, 'adm-2', t1);
  return o;
};

const perfil = (extra: Partial<PerfilDaFicha> = {}): PerfilDaFicha => ({
  uf: 'MT',
  municipio: 'Poconé',
  atividades: [],
  ...extra,
});

describe('OrientacaoDeRegularizacao', () => {
  it('nasce como rascunho na versão 1, sem revisão', () => {
    const o = nova();
    expect(o.versoes).toHaveLength(1);
    expect(o.versoes[0]).toMatchObject({
      versao: 1,
      estado: 'rascunho',
      redigidaPor: 'adm-1',
      redigidaEm: t0,
    });
    expect(o.versoes[0]!.revisao).toBeUndefined();
    expect(o.vigente()).toBeUndefined();
  });

  it('normaliza o conteúdo: tira espaços, UF em maiúsculas, itens vazios fora', () => {
    const o = nova({
      uf: 'mt',
      municipios: [' Poconé ', 'Cáceres'],
      passos: ['  Passo um ', ' '],
      documentosNecessarios: [' CPF ', ''],
      finalidade: '  Para quê  ',
    });
    expect(o.versoes[0]!.conteudo).toMatchObject({
      uf: 'MT',
      municipios: ['Poconé', 'Cáceres'],
      passos: ['Passo um'],
      documentosNecessarios: ['CPF'],
      finalidade: 'Para quê',
    });
  });

  it('aceita orientação sem documento a levar', () => {
    expect(nova({ documentosNecessarios: [] }).versoes[0]!.conteudo.documentosNecessarios).toEqual(
      [],
    );
  });

  it.each([
    [{ fonte: '' }, 'FONTE_OBRIGATORIA'],
    [{ fonte: '  ' }, 'FONTE_OBRIGATORIA'],
    [{ fonte: 'site do órgão' }, 'FONTE_INVALIDA'],
    [{ fonte: 'ftp://exemplo.org' }, 'FONTE_INVALIDA'],
    [{ uf: 'Mato Grosso' }, 'UF_INVALIDA'],
    [{ municipios: [] }, 'MUNICIPIOS_INVALIDOS'],
    [{ municipios: [' '] }, 'MUNICIPIOS_INVALIDOS'],
    [{ finalidade: ' ' }, 'FINALIDADE_OBRIGATORIA'],
    [{ passos: [] }, 'PASSOS_OBRIGATORIOS'],
    [{ passos: [' '] }, 'PASSOS_OBRIGATORIOS'],
    [
      { atendimento: { servico: ' ', canais: [{ tipo: 'site', descricao: 'x' }] } },
      'SERVICO_OBRIGATORIO',
    ],
    [{ atendimento: { servico: 'Serviço', canais: [] } }, 'CANAL_OBRIGATORIO'],
    [
      { atendimento: { servico: 'Serviço', canais: [{ tipo: 'pombo' as never, descricao: 'x' }] } },
      'CANAL_INVALIDO',
    ],
    [
      { atendimento: { servico: 'Serviço', canais: [{ tipo: 'site', descricao: ' ' }] } },
      'CANAL_INVALIDO',
    ],
    [{ regras: [{}] }, 'REGRA_INVALIDA'],
    [{ regras: [{ ufs: ['MT'] }] }, 'REGRA_INVALIDA'],
    [{ regras: [{ municipios: ['Poconé'] }] }, 'REGRA_INVALIDA'],
    [
      { finalidade: 'x'.repeat(TAMANHOS_MAXIMOS_DA_ORIENTACAO.finalidade + 1) },
      'TEXTO_LONGO_DEMAIS',
    ],
    [
      { passos: Array(TAMANHOS_MAXIMOS_DA_ORIENTACAO.itens + 1).fill('Passo') },
      'LISTA_LONGA_DEMAIS',
    ],
    [{ passos: ['x'.repeat(TAMANHOS_MAXIMOS_DA_ORIENTACAO.item + 1)] }, 'TEXTO_LONGO_DEMAIS'],
  ] as const)('recusa conteúdo inválido %o', (extra, codigo) => {
    expect(() => nova(extra as Partial<ConteudoDaOrientacao>)).toThrow(erro(codigo));
  });

  it.each([
    [{ id: ' ' }, 'ID_OBRIGATORIO'],
    [{ requisitoId: ' ' }, 'REQUISITO_OBRIGATORIO'],
    [{ por: ' ' }, 'REVISOR_OBRIGATORIO'],
  ])('recusa criação sem %o', (extra, codigo) => {
    expect(() =>
      OrientacaoDeRegularizacao.criar({
        id: 'o1',
        requisitoId: 'caf',
        conteudo: conteudo(),
        por: 'adm-1',
        agora: t0,
        ...extra,
      }),
    ).toThrow(erro(codigo));
  });

  it('redigir com rascunho aberto substitui o rascunho, sem nova versão', () => {
    const o = nova();
    o.redigir(conteudo({ finalidade: 'Outra' }), 'adm-3', t1);
    expect(o.versoes).toHaveLength(1);
    expect(o.versoes[0]).toMatchObject({
      estado: 'rascunho',
      redigidaPor: 'adm-3',
      redigidaEm: t1,
      conteudo: expect.objectContaining({ finalidade: 'Outra' }),
    });
  });

  it('publicar registra quem revisou e quando; só a versão publicada vale', () => {
    const o = publicada();
    expect(o.vigente()).toMatchObject({
      versao: 1,
      estado: 'publicado',
      revisao: { por: 'adm-2', em: t1 },
    });
    expect(() => o.publicar(1, 'adm-2', t1)).toThrow(erro('SEM_RASCUNHO'));
  });

  it('publicar confere a versão do rascunho (evita publicar algo que mudou)', () => {
    const o = nova();
    expect(() => o.publicar(2, 'adm-2', t1)).toThrow(erro('VERSAO_DESATUALIZADA'));
    expect(() => o.publicar(1, ' ', t1)).toThrow(erro('REVISOR_OBRIGATORIO'));
    expect(o.vigente()).toBeUndefined();
  });

  it('redigir depois de publicar abre nova versão; a publicada segue valendo e intacta', () => {
    const o = publicada();
    o.redigir(conteudo({ finalidade: 'Nova finalidade' }), 'adm-1', t2);
    expect(o.versoes.map((v) => [v.versao, v.estado])).toEqual([
      [1, 'publicado'],
      [2, 'rascunho'],
    ]);
    expect(o.vigente()?.versao).toBe(1);
    expect(o.vigente()?.conteudo.finalidade).toBe(conteudo().finalidade);
  });

  it('publicar a nova versão retira a anterior, que fica no histórico', () => {
    const o = publicada();
    o.redigir(conteudo({ finalidade: 'Nova' }), 'adm-1', t2);
    o.publicar(2, 'adm-2', t2);
    expect(o.vigente()?.versao).toBe(2);
    expect(o.versao(1)).toMatchObject({
      estado: 'retirado',
      retirada: { por: 'adm-2', em: t2, motivo: 'Substituída pela versão 2' },
      conteudo: expect.objectContaining({ finalidade: conteudo().finalidade }),
    });
    expect(o.versao(3)).toBeUndefined();
  });

  it('retirar tira a orientação do atendimento, com motivo', () => {
    const o = publicada();
    expect(() => o.retirar(' ', 'adm-2', t2)).toThrow(erro('MOTIVO_OBRIGATORIO'));
    o.retirar('Órgão mudou o atendimento', 'adm-2', t2);
    expect(o.vigente()).toBeUndefined();
    expect(o.versao(1)).toMatchObject({
      estado: 'retirado',
      retirada: { motivo: 'Órgão mudou o atendimento', por: 'adm-2', em: t2 },
    });
    expect(() => o.retirar('de novo', 'adm-2', t2)).toThrow(erro('SEM_VERSAO_PUBLICADA'));
  });

  it('depois de retirada, redigir abre nova versão', () => {
    const o = publicada();
    o.retirar('Desatualizada', 'adm-2', t2);
    o.redigir(conteudo(), 'adm-1', t2);
    expect(o.versoes.map((v) => [v.versao, v.estado])).toEqual([
      [1, 'retirado'],
      [2, 'rascunho'],
    ]);
  });

  it('foto e restaurar preservam todas as versões', () => {
    const o = publicada();
    o.redigir(conteudo({ municipios: ['Poconé'] }), 'adm-1', t2);
    const r = OrientacaoDeRegularizacao.restaurar(o.foto());
    expect(r.foto()).toEqual(o.foto());
    expect(r.atualizadaEm).toEqual(t2);
  });
});

describe('selecionarOrientacao', () => {
  it('devolve a versão publicada que vale para a região do perfil', () => {
    const resultado = selecionarOrientacao([publicada()], 'caf', perfil());
    expect(resultado).toMatchObject({
      tipo: 'orientacao',
      orientacaoId: 'o1',
      versao: { versao: 1, estado: 'publicado' },
    });
  });

  it('conteúdo não publicado (rascunho ou retirado) não é usado', () => {
    const retirada = publicada({}, 'o2');
    retirada.retirar('Desatualizada', 'adm-2', t2);
    expect(selecionarOrientacao([nova(), retirada], 'caf', perfil())).toEqual({
      tipo: 'sem-orientacao-confiavel',
      motivo: 'ausente',
    });
  });

  it('com nova versão em rascunho, entrega a publicada', () => {
    const o = publicada();
    o.redigir(conteudo({ finalidade: 'Ainda não revisada' }), 'adm-1', t2);
    const r = selecionarOrientacao([o], 'caf', perfil());
    expect(r.tipo === 'orientacao' && r.versao.versao).toBe(1);
  });

  it('região incompatível não é usada (outra UF ou outro município)', () => {
    const pa = publicada({ uf: 'PA' }, 'o1');
    const sinop = publicada({ municipios: ['Sinop'] }, 'o2');
    expect(selecionarOrientacao([pa, sinop], 'caf', perfil())).toMatchObject({
      tipo: 'sem-orientacao-confiavel',
      motivo: 'ausente',
    });
  });

  it('município ainda não confirmado não casa com orientação municipal', () => {
    const r = selecionarOrientacao(
      [publicada({ municipios: ['Poconé'] })],
      'caf',
      perfil({ municipio: '' }),
    );
    expect(r.tipo).toBe('sem-orientacao-confiavel');
  });

  it('só considera orientações do requisito pedido', () => {
    expect(selecionarOrientacao([publicada({}, 'o1', 'car')], 'caf', perfil()).tipo).toBe(
      'sem-orientacao-confiavel',
    );
  });

  it('respeita as regras de perfil (posse, atividade, área, linha de crédito)', () => {
    const arrendada = publicada({ regras: [{ tiposDePosse: ['arrendada'] }] });
    expect(selecionarOrientacao([arrendada], 'caf', perfil()).tipo).toBe(
      'sem-orientacao-confiavel',
    );
    expect(
      selecionarOrientacao([arrendada], 'caf', perfil({ tipoDePosse: 'arrendada' })).tipo,
    ).toBe('orientacao');
  });

  it('a mais específica vence: municipal antes de estadual; com perfil antes de geral', () => {
    const estadual = publicada({}, 'a');
    const municipal = publicada({ municipios: ['pocone'] }, 'b');
    const comPerfil = publicada({ regras: [{ tiposDePosse: ['propria'] }] }, 'c');
    const ids = (lista: OrientacaoDeRegularizacao[], p = perfil({ tipoDePosse: 'propria' })) => {
      const r = selecionarOrientacao(lista, 'caf', p);
      return r.tipo === 'orientacao' ? r.orientacaoId : r.motivo;
    };
    expect(ids([estadual, municipal])).toBe('b');
    expect(ids([estadual, comPerfil])).toBe('c');
    expect(ids([estadual, comPerfil, municipal])).toBe('b');
  });

  it('duas orientações igualmente específicas são conflito: encaminhar a uma pessoa', () => {
    expect(selecionarOrientacao([publicada({}, 'a'), publicada({}, 'b')], 'caf', perfil())).toEqual(
      { tipo: 'sem-orientacao-confiavel', motivo: 'conflito' },
    );
  });
});

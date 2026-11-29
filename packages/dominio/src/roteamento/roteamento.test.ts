import { describe, expect, it } from 'vitest';
import { Instituicao, type DadosDaInstituicao } from './instituicao';
import { decidirRoteamento, municipioCitado, opcaoNaResposta } from './roteamento';

const t0 = new Date('2026-11-29T12:00:00Z');

const instituicao = (id: string, codigo: string, d: Partial<DadosDaInstituicao>) =>
  Instituicao.criar(
    id,
    { nome: id, tipo: 'ater', municipios: [], apelidos: [], intermediarios: [], ...d },
    codigo,
    t0,
  );

const sicrediPocone = instituicao('sicredi-pocone', 'PD-AAAA01', {
  nome: 'Sicredi Poconé',
  tipo: 'cooperativa-de-credito',
  apelidos: ['Sicredi'],
  municipios: ['Poconé'],
});
const sicrediCaceres = instituicao('sicredi-caceres', 'PD-AAAA02', {
  nome: 'Sicredi Cáceres',
  tipo: 'cooperativa-de-credito',
  apelidos: ['Sicredi'],
  municipios: ['Cáceres'],
});
const empaer = instituicao('empaer-pocone', 'PD-AAAA03', {
  nome: 'Empaer Poconé',
  apelidos: ['Empaer'],
  municipios: ['Poconé', 'Nossa Senhora do Livramento'],
  intermediarios: [
    { nome: 'Técnico Exemplo', apelidos: ['seu Exemplo'], usuarioId: 'tec-1' },
    { nome: 'Técnica Modelo', apelidos: [] },
  ],
});
const todas = [sicrediPocone, sicrediCaceres, empaer];

const decidir = (falas: string[], municipio = '', codigoDeConvite?: string) =>
  decidirRoteamento({ falas, municipio, ...(codigoDeConvite ? { codigoDeConvite } : {}) }, todas);

describe('decidirRoteamento: ordem convite → citação → município → fila geral', () => {
  it('o convite vence a citação e o município', () => {
    expect(decidir(['sou do Sicredi de Cáceres'], 'Poconé', 'PD-AAAA03')).toEqual({
      tipo: 'atribuir',
      motivo: 'convite',
      destino: { instituicaoId: 'empaer-pocone' },
    });
  });

  it('código desconhecido não decide: segue para a citação', () => {
    expect(decidir(['o técnico da Empaer'], '', 'PD-ZZZZ99')).toMatchObject({
      motivo: 'citacao',
      destino: { instituicaoId: 'empaer-pocone' },
    });
  });

  it('a citação vence o município', () => {
    expect(decidir(['quem me atende é a empaer'], 'Cáceres')).toEqual({
      tipo: 'atribuir',
      motivo: 'citacao',
      destino: { instituicaoId: 'empaer-pocone' },
    });
  });

  it('pessoa citada leva o lead já com o responsável dela', () => {
    expect(decidir(['O técnico é o seu Exemplo'])).toEqual({
      tipo: 'atribuir',
      motivo: 'citacao',
      destino: { instituicaoId: 'empaer-pocone', intermediarioId: 'tec-1' },
    });
  });

  it('pessoa sem login leva o lead só para a instituição; duas pessoas também', () => {
    expect(decidir(['é a Técnica Modelo que me ajuda'])).toMatchObject({
      destino: { instituicaoId: 'empaer-pocone' },
    });
    expect(decidir(['falei com o Técnico Exemplo e com a Técnica Modelo'])).toEqual({
      tipo: 'atribuir',
      motivo: 'citacao',
      destino: { instituicaoId: 'empaer-pocone' },
    });
  });

  it('menção ambígua desempata pelo município da ficha', () => {
    expect(decidir(['sou do Sicredi'], 'Cáceres')).toEqual({
      tipo: 'atribuir',
      motivo: 'citacao',
      destino: { instituicaoId: 'sicredi-caceres' },
    });
  });

  it('menção ambígua sem município que desempate: pergunta ao agricultor', () => {
    expect(decidir(['sou do Sicredi'])).toEqual({
      tipo: 'perguntar',
      candidatos: [{ instituicaoId: 'sicredi-pocone' }, { instituicaoId: 'sicredi-caceres' }],
    });
    expect(decidir(['sou do Sicredi'], 'Sinop')).toMatchObject({ tipo: 'perguntar' });
  });

  it('duas citadas no mesmo município: pergunta só entre as de lá', () => {
    expect(decidir(['vou no Sicredi ou na Empaer'], 'Poconé')).toEqual({
      tipo: 'perguntar',
      candidatos: [{ instituicaoId: 'sicredi-pocone' }, { instituicaoId: 'empaer-pocone' }],
    });
  });

  it('sem citação: a única instituição do município', () => {
    expect(decidir(['tenho dez hectares'], 'Nossa Senhora do Livramento')).toEqual({
      tipo: 'atribuir',
      motivo: 'municipio',
      destino: { instituicaoId: 'empaer-pocone' },
    });
  });

  it('duas no município, município desconhecido ou nada citado: fila geral', () => {
    expect(decidir(['tenho dez hectares'], 'Poconé')).toEqual({ tipo: 'fila-geral' });
    expect(decidir(['tenho dez hectares'], 'Sinop')).toEqual({ tipo: 'fila-geral' });
    expect(decidir([])).toEqual({ tipo: 'fila-geral' });
    expect(decidirRoteamento({ falas: ['sou do Sicredi'], municipio: 'Poconé' }, [])).toEqual({
      tipo: 'fila-geral',
    });
  });

  it('não confunde pedaço de palavra com apelido', () => {
    expect(decidir(['comprei um sicrediário'])).toEqual({ tipo: 'fila-geral' });
  });
});

describe('municipioCitado', () => {
  it.each([
    ['sou de Poconé', 'Poconé'],
    ['Moro em pocone, na comunidade Bananal', 'Poconé'],
    ['sou do Sicredi de Cáceres', 'Cáceres'],
    ['aqui em Nossa Senhora do Livramento chove muito', 'Nossa Senhora do Livramento'],
    ['a gente mora no município de Várzea Grande', 'Várzea Grande'],
    ['vivo em Barra do Garças faz tempo', 'Barra do Garças'],
  ])('"%s" → %s', (fala, municipio) => {
    expect(municipioCitado(fala)).toBe(municipio);
  });

  it.each([
    'meu filho mora em Cuiabá',
    'eu morava em Cáceres',
    'não moro em Poconé',
    'minha esposa Cláudia cuida da horta',
    'vendo leite em Poconé',
    'moro em Poconé, mas sou de Cáceres',
    'moro em Goiânia',
  ])('"%s" → não decide', (fala) => {
    expect(municipioCitado(fala)).toBeUndefined();
  });
});

describe('opcaoNaResposta', () => {
  const opcoes = [sicrediPocone, sicrediCaceres];
  it.each([
    ['o Sicredi Cáceres', 'sicredi-caceres'],
    ['a de Poconé', 'sicredi-pocone'],
    ['cacres', undefined],
    ['Sicredi', undefined],
    ['tenho dez hectares', undefined],
  ])('"%s" → %s', (resposta, id) => {
    expect(opcaoNaResposta(resposta, opcoes)?.id).toBe(id);
  });

  it('a pessoa citada decide entre instituições diferentes', () => {
    expect(opcaoNaResposta('é o Técnico Exemplo', [sicrediPocone, empaer])?.id).toBe(
      'empaer-pocone',
    );
  });
});

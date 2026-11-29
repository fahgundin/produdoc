import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { FichaFamilia } from './ficha-familia';

const t0 = new Date('2026-11-29T12:00:00Z');
const t1 = new Date('2026-11-29T13:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const doWhatsApp = (municipio = '') =>
  FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Agricultor(a)',
    telefone: '65999990001',
    municipio,
    uf: 'MT',
    origem: 'whatsapp',
    agora: t0,
  });

const lead = () => {
  const f = doWhatsApp();
  f.mudarEtapa('em-validacao', 'sistema', t0);
  f.mudarEtapa('novo-lead', 'sistema', t0);
  return f;
};

const restaurada = (f: FichaFamilia) => FichaFamilia.restaurar(f.foto());

describe('município informado pelo agricultor', () => {
  it('preenche a ficha do WhatsApp sem município, no nome oficial, e não entra no perfil', () => {
    const f = doWhatsApp();
    expect(f.informarMunicipio('pocone', 'audio', t1)).toBe(true);
    expect(f.municipio).toBe('Poconé');
    expect(f.origemDoMunicipio).toBe('audio');
    expect(f.atualizadaEm).toEqual(t1);
    expect(f.perfil().municipio).toBe('');
    expect(restaurada(f).municipio).toBe('Poconé');
    expect(restaurada(f).origemDoMunicipio).toBe('audio');
  });

  it('o primeiro vale: não troca o que já existe nem o da ficha do painel', () => {
    const f = doWhatsApp();
    f.informarMunicipio('Poconé', 'texto', t0);
    expect(f.informarMunicipio('Cáceres', 'localizacao', t1)).toBe(false);
    expect(f.municipio).toBe('Poconé');

    const painel = FichaFamilia.criar({
      id: 'f2',
      nomeResponsavel: 'Ana Exemplo',
      telefone: '65999990002',
      municipio: 'Sinop',
      uf: 'MT',
      origem: 'painel',
      agora: t0,
    });
    expect(painel.informarMunicipio('Cáceres', 'texto', t1)).toBe(false);
    expect(painel.municipio).toBe('Sinop');
    expect(painel.perfil().municipio).toBe('Sinop');
  });

  it('recusa município fora de MT', () => {
    expect(() => doWhatsApp().informarMunicipio('Goiânia', 'texto', t1)).toThrow(
      erro('MUNICIPIO_INVALIDO'),
    );
  });
});

describe('localização e convite', () => {
  it('guarda a última localização e recusa coordenada impossível', () => {
    const f = doWhatsApp();
    f.registrarLocalizacao(-16.25, -56.62, t0);
    f.registrarLocalizacao(-16.26, -56.63, t1);
    expect(restaurada(f).localizacao).toEqual({ latitude: -16.26, longitude: -56.63, em: t1 });
    expect(() => f.registrarLocalizacao(91, 0, t1)).toThrow(erro('LOCALIZACAO_INVALIDA'));
    expect(() => f.registrarLocalizacao(Number.NaN, 0, t1)).toThrow(erro('LOCALIZACAO_INVALIDA'));
    expect(doWhatsApp().localizacao).toBeUndefined();
  });

  it('guarda o código do convite até a ficha ter instituição', () => {
    const f = lead();
    expect(f.registrarConvite('PD-AAAA01', t0)).toBe(true);
    expect(f.registrarConvite('PD-AAAA01', t1)).toBe(false);
    expect(restaurada(f).convite).toEqual({ codigo: 'PD-AAAA01', em: t0 });
    f.rotear({ instituicaoId: 'coop-1' }, 'convite', t1);
    expect(f.registrarConvite('PD-BBBB02', t1)).toBe(false);
    expect(f.convite?.codigo).toBe('PD-AAAA01');
  });
});

describe('rotear', () => {
  it('atribui o lead sem instituição e registra o motivo na linha do tempo', () => {
    const f = lead();
    f.rotear({ instituicaoId: 'coop-1', intermediarioId: 'tec-1' }, 'citacao', t1, 'Citou a Coop');
    expect(f.instituicaoId).toBe('coop-1');
    expect(f.intermediarioId).toBe('tec-1');
    expect(f.etapa).toBe('novo-lead');
    expect(f.eventos.at(-1)).toEqual({
      tipo: 'ficha-atribuida',
      em: t1,
      autor: 'sistema',
      instituicaoId: 'coop-1',
      intermediarioId: 'tec-1',
      observacao: 'Citou a Coop',
      motivo: 'citacao',
    });
  });

  it('não roteia de novo nem fora da caixa de leads', () => {
    const f = lead();
    f.rotear({ instituicaoId: 'coop-1' }, 'municipio', t1);
    expect(() => f.rotear({ instituicaoId: 'coop-2' }, 'municipio', t1)).toThrow(
      erro('LEAD_JA_ATRIBUIDO'),
    );
    expect(() => doWhatsApp().rotear({ instituicaoId: 'coop-1' }, 'convite', t1)).toThrow(
      erro('LEAD_INDISPONIVEL'),
    );
  });

  it('a pergunta guarda as opções e se encerra quando o lead é roteado', () => {
    const f = lead();
    f.perguntarInstituicao(['coop-1', 'coop-2'], t1);
    expect(restaurada(f).escolhaDeInstituicao).toEqual(['coop-1', 'coop-2']);
    f.rotear({ instituicaoId: 'coop-2' }, 'citacao', t1);
    expect(f.escolhaDeInstituicao).toEqual([]);
    expect(f.foto().escolhaDeInstituicao).toBeUndefined();
    expect(() => lead().perguntarInstituicao(['coop-1'], t1)).toThrow(erro('ESCOLHA_INVALIDA'));
  });
});

describe('reencaminharLead', () => {
  it('passa o lead a outra instituição, sem responsável, com o motivo e o CPF mascarado', () => {
    const f = lead();
    f.rotear({ instituicaoId: 'coop-1', intermediarioId: 'tec-1' }, 'municipio', t0);
    f.reencaminharLead('empaer-1', 'tec-1', t1, 'Mora em outra área. CPF 529.982.247-25');
    expect(f.instituicaoId).toBe('empaer-1');
    expect(f.intermediarioId).toBeUndefined();
    expect(f.eventos.at(-1)).toMatchObject({
      tipo: 'ficha-atribuida',
      autor: 'tec-1',
      instituicaoId: 'empaer-1',
      motivo: 'reencaminhado',
      observacao: expect.not.stringContaining('529.982.247-25') as string,
    });
  });

  it('recusa a mesma instituição e ficha que não é lead', () => {
    const f = lead();
    f.rotear({ instituicaoId: 'coop-1' }, 'municipio', t0);
    expect(() => f.reencaminharLead('coop-1', 'tec-1', t1)).toThrow(erro('MESMA_INSTITUICAO'));
    expect(() => doWhatsApp().reencaminharLead('coop-1', 'tec-1', t1)).toThrow(
      erro('LEAD_INDISPONIVEL'),
    );
    f.reencaminharLead('coop-2', 'tec-1', t1);
    expect(f.eventos.at(-1)).not.toHaveProperty('observacao');
  });
});

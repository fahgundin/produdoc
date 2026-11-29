import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { FichaFamilia } from './ficha-familia';

const t0 = new Date('2026-11-20T12:00:00Z');
const virouLead = new Date('2026-11-22T12:00:00Z');
const depois = (dias: number, ms = 0) => new Date(virouLead.getTime() + dias * 86_400_000 + ms);
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const emColeta = () =>
  FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: t0,
  });

const lead = () => {
  const f = emColeta();
  f.mudarEtapa('em-validacao', 'sistema', t0);
  f.mudarEtapa('novo-lead', 'sistema', virouLead);
  return f;
};

const quem = { instituicaoId: 'coop-1', intermediarioId: 'tec-1' };

describe('leadDesde', () => {
  it('é o momento em que a ficha virou lead, não o primeiro contato', () => {
    expect(lead().leadDesde).toEqual(virouLead);
  });

  it('não existe fora da etapa novo-lead', () => {
    expect(emColeta().leadDesde).toBeUndefined();
  });

  it('ficha antiga sem o evento da mudança usa a data de criação', () => {
    const antiga = FichaFamilia.restaurar({ ...lead().foto(), eventos: [] });
    expect(antiga.leadDesde).toEqual(t0);
  });
});

describe('semResponsavelHaMaisDe', () => {
  it('só vale depois de passar o prazo inteiro', () => {
    const f = lead();
    expect(f.semResponsavelHaMaisDe(3, depois(3))).toBe(false);
    expect(f.semResponsavelHaMaisDe(3, depois(3, 1))).toBe(true);
  });

  it('atribuição só à instituição continua sem responsável', () => {
    const f = lead();
    f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', virouLead);
    expect(f.semResponsavelHaMaisDe(3, depois(4))).toBe(true);
  });

  it('lead com responsável não entra no indicador', () => {
    const f = lead();
    f.atribuir(quem, 'adm-1', virouLead);
    expect(f.semResponsavelHaMaisDe(3, depois(10))).toBe(false);
  });

  it('ficha que não é lead não entra no indicador', () => {
    expect(emColeta().semResponsavelHaMaisDe(3, depois(10))).toBe(false);
  });
});

describe('assumirLead', () => {
  it('atribui a quem assumiu e leva a ficha para conferência', () => {
    const f = lead();
    f.assumirLead(quem, depois(1));
    expect(f.etapa).toBe('em-conferencia');
    expect(f.instituicaoId).toBe('coop-1');
    expect(f.intermediarioId).toBe('tec-1');
    expect(f.eventos.slice(-2)).toEqual([
      { tipo: 'ficha-atribuida', em: depois(1), autor: 'tec-1', ...quem },
      {
        tipo: 'etapa-alterada',
        em: depois(1),
        autor: 'tec-1',
        de: 'novo-lead',
        para: 'em-conferencia',
      },
    ]);
  });

  it('não repete a atribuição quando o lead já era da pessoa', () => {
    const f = lead();
    f.atribuir(quem, 'adm-1', virouLead);
    f.assumirLead(quem, depois(1));
    expect(f.eventos.filter((e) => e.tipo === 'ficha-atribuida')).toHaveLength(1);
    expect(f.etapa).toBe('em-conferencia');
  });

  it('recusa ficha que não é mais lead, sem mexer nela', () => {
    const f = lead();
    f.assumirLead(quem, depois(1));
    const eventos = f.eventos.length;
    expect(() => f.assumirLead(quem, depois(2))).toThrow(erro('LEAD_INDISPONIVEL'));
    expect(f.eventos).toHaveLength(eventos);
  });
});

describe('descartarLead', () => {
  it('encerra o lead guardando o motivo', () => {
    const f = lead();
    f.descartarLead(' Número de outra pessoa ', 'tec-1', depois(1));
    expect(f.etapa).toBe('encerrado');
    expect(f.eventos.at(-1)).toMatchObject({
      de: 'novo-lead',
      para: 'encerrado',
      observacao: 'Número de outra pessoa',
    });
  });

  it('mascara CPF escrito no motivo', () => {
    const f = lead();
    f.descartarLead('Repetido: CPF 529.982.247-25', 'tec-1', depois(1));
    expect(f.eventos.at(-1)).toMatchObject({ observacao: 'Repetido: CPF ***.982.247-**' });
  });

  it('exige o motivo', () => {
    const f = lead();
    expect(() => f.descartarLead('  ', 'tec-1', depois(1))).toThrow(erro('MOTIVO_OBRIGATORIO'));
    expect(f.etapa).toBe('novo-lead');
  });

  it('recusa ficha que não é lead', () => {
    expect(() => emColeta().descartarLead('motivo', 'tec-1', depois(1))).toThrow(
      erro('LEAD_INDISPONIVEL'),
    );
  });
});

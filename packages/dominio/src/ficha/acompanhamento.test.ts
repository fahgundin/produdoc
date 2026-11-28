import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { catalogoInicialDeMT } from '../checklist/catalogo-inicial';
import { FichaFamilia, type DadosNovaFicha } from './ficha-familia';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-11-29T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const ficha = (extra: Partial<DadosNovaFicha> = {}) => {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'whatsapp',
    agora: t0,
    ...extra,
  });
  const { requisitos, modelo } = catalogoInicialDeMT(t0);
  f.montarChecklist(modelo, requisitos, t0);
  return f;
};

describe('acompanhamento do cadastro', () => {
  describe('etapa inicial', () => {
    it('ficha do WhatsApp começa em coleta, sem instituição nem responsável', () => {
      const f = ficha();
      expect(f.etapa).toBe('em-coleta');
      expect(f.instituicaoId).toBeUndefined();
      expect(f.intermediarioId).toBeUndefined();
    });

    it('ficha criada pelo intermediário já começa em conferência', () => {
      expect(ficha({ origem: 'painel' }).etapa).toBe('em-conferencia');
    });

    it('a criação é o primeiro evento da linha do tempo', () => {
      expect(ficha().eventos).toEqual([
        { tipo: 'ficha-criada', em: t0, autor: 'sistema', origem: 'whatsapp' },
      ]);
    });
  });

  describe('mudarEtapa', () => {
    it('caminho do WhatsApp: coleta → validação → novo lead → conferência', () => {
      const f = ficha();
      f.mudarEtapa('em-validacao', 'sistema', t1);
      f.mudarEtapa('novo-lead', 'sistema', t1);
      f.mudarEtapa('em-conferencia', 'tecnico-1', t1, 'Assumi o atendimento');
      expect(f.etapa).toBe('em-conferencia');
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'etapa-alterada',
        em: t1,
        autor: 'tecnico-1',
        de: 'novo-lead',
        para: 'em-conferencia',
        observacao: 'Assumi o atendimento',
      });
      expect(f.atualizadaEm).toEqual(t1);
    });

    it('lead do WhatsApp não pula a validação', () => {
      expect(() => ficha().mudarEtapa('novo-lead', 'sistema', t1)).toThrow(
        erro('TRANSICAO_INVALIDA'),
      );
    });

    it('validação pode devolver para a coleta (falta perguntar algo ao agricultor)', () => {
      const f = ficha();
      f.mudarEtapa('em-validacao', 'sistema', t1);
      f.mudarEtapa('em-coleta', 'sistema', t1, 'Falta tipo de posse');
      expect(f.etapa).toBe('em-coleta');
    });

    it('recusa mudar para a mesma etapa', () => {
      expect(() => ficha().mudarEtapa('em-coleta', 'sistema', t1)).toThrow(
        erro('TRANSICAO_INVALIDA'),
      );
    });

    it('pronto para proposta exige todos os documentos conferidos', () => {
      const f = ficha({ origem: 'painel' });
      expect(() => f.mudarEtapa('pronto-para-proposta', 'tecnico-1', t1)).toThrow(
        erro('PENDENCIAS_ABERTAS'),
      );
      for (const item of f.checklist.itens) f.atualizarDocumento(item.id, 'conferido', t1);
      f.mudarEtapa('pronto-para-proposta', 'tecnico-1', t1);
      expect(f.etapa).toBe('pronto-para-proposta');
    });

    it('encerrar exige motivo; ficha encerrada pode ser reaberta em conferência', () => {
      const f = ficha({ origem: 'painel' });
      expect(() => f.mudarEtapa('encerrado', 'tecnico-1', t1)).toThrow(erro('MOTIVO_OBRIGATORIO'));
      f.mudarEtapa('encerrado', 'tecnico-1', t1, 'Família desistiu');
      f.mudarEtapa('em-conferencia', 'tecnico-1', t1, 'Família voltou');
      expect(f.etapa).toBe('em-conferencia');
    });

    it('exige autor', () => {
      expect(() => ficha().mudarEtapa('em-validacao', '  ', t1)).toThrow(erro('AUTOR_OBRIGATORIO'));
    });
  });

  describe('atribuir', () => {
    it('atribui a uma instituição e, opcionalmente, a um intermediário, com evento', () => {
      const f = ficha();
      f.atribuir({ instituicaoId: 'coop-1' }, 'sistema', t1);
      expect(f.instituicaoId).toBe('coop-1');
      expect(f.intermediarioId).toBeUndefined();
      f.atribuir(
        { instituicaoId: 'coop-1', intermediarioId: 'tecnico-2' },
        'tecnico-1',
        t1,
        'Mora perto dela',
      );
      expect(f.intermediarioId).toBe('tecnico-2');
      expect(f.eventos.at(-1)).toEqual({
        tipo: 'ficha-atribuida',
        em: t1,
        autor: 'tecnico-1',
        instituicaoId: 'coop-1',
        intermediarioId: 'tecnico-2',
        observacao: 'Mora perto dela',
      });
    });

    it('trocar de instituição sem intermediário tira o responsável anterior', () => {
      const f = ficha();
      f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'tecnico-2' }, 'sistema', t1);
      f.atribuir({ instituicaoId: 'empaer' }, 'sistema', t1);
      expect(f.intermediarioId).toBeUndefined();
    });

    it('exige instituição e autor', () => {
      expect(() => ficha().atribuir({ instituicaoId: ' ' }, 'sistema', t1)).toThrow(
        erro('INSTITUICAO_OBRIGATORIA'),
      );
      expect(() => ficha().atribuir({ instituicaoId: 'coop-1' }, '', t1)).toThrow(
        erro('AUTOR_OBRIGATORIO'),
      );
    });
  });

  it('foto e restaurar preservam etapa, atribuição e eventos; foto antiga ganha etapa pela origem', () => {
    const f = ficha();
    f.mudarEtapa('em-validacao', 'sistema', t1);
    f.atribuir({ instituicaoId: 'coop-1', intermediarioId: 'tecnico-2' }, 'sistema', t1);
    expect(FichaFamilia.restaurar(f.foto()).foto()).toEqual(f.foto());

    const antiga: Partial<ReturnType<FichaFamilia['foto']>> = ficha({ origem: 'painel' }).foto();
    delete antiga.etapa;
    delete antiga.eventos;
    const restaurada = FichaFamilia.restaurar(antiga as ReturnType<FichaFamilia['foto']>);
    expect(restaurada.etapa).toBe('em-conferencia');
    expect(restaurada.eventos).toEqual([]);
  });
});

describe('boas-vindas ao WhatsApp (#20)', () => {
  it('registra o envio como evento, com telefone e quem confirmou o consentimento', () => {
    const f = ficha({ origem: 'painel' });
    expect(f.boasVindasEnviadasEm).toBeUndefined();
    f.registrarBoasVindas('tec-1', t1);
    expect(f.boasVindasEnviadasEm).toEqual(t1);
    expect(f.eventos.at(-1)).toEqual({
      tipo: 'boas-vindas-enviada',
      em: t1,
      autor: 'tec-1',
      telefone: '5565999990001',
      consentimentoConfirmadoPor: 'tec-1',
    });
    expect(f.atualizadaEm).toEqual(t1);
    expect(FichaFamilia.restaurar(f.foto()).boasVindasEnviadasEm).toEqual(t1);
  });

  it('só uma vez por ficha', () => {
    const f = ficha({ origem: 'painel' });
    f.registrarBoasVindas('tec-1', t1);
    expect(() => f.registrarBoasVindas('tec-2', t1)).toThrow(erro('BOAS_VINDAS_JA_ENVIADAS'));
    expect(f.eventos.filter((e) => e.tipo === 'boas-vindas-enviada')).toHaveLength(1);
  });

  it('exige o autor', () => {
    expect(() => ficha().registrarBoasVindas(' ', t1)).toThrow(erro('AUTOR_OBRIGATORIO'));
  });
});

import { describe, expect, it } from 'vitest';
import { FichaFamilia } from '../ficha/ficha-familia';
import { catalogoInicialDeMT } from './catalogo-inicial';

const t0 = new Date('2026-11-28T12:00:00Z');
const TODOS = [
  'cpf',
  'identidade',
  'comprovante-residencia',
  'caf',
  'comprovante-terra',
  'car',
  'consulta-embargo',
];

const ficha = () => {
  const f = FichaFamilia.criar({
    id: 'f1',
    nomeResponsavel: 'Ana Exemplo',
    telefone: '65999990001',
    municipio: 'Poconé',
    uf: 'MT',
    origem: 'painel',
    agora: t0,
  });
  const { requisitos, modelo } = catalogoInicialDeMT(t0);
  f.montarChecklist(modelo, requisitos, t0);
  return f;
};

describe('prontidão documental', () => {
  it('conta o que falta por situação e por camada', () => {
    const f = ficha();
    f.atualizarDocumento('cpf', 'conferido', t0);
    f.atualizarDocumento('identidade', 'enviado', t0);
    f.atualizarDocumento('car', 'irregular', t0, 'CAR suspenso');

    expect(f.checklist.prontidao()).toEqual({
      pronta: false,
      exigidos: 7,
      conferidos: 1,
      pendentes: 4,
      enviados: 1,
      irregulares: 1,
      camadas: [
        { camada: 1, exigidos: 3, conferidos: 1 },
        { camada: 2, exigidos: 1, conferidos: 0 },
        { camada: 3, exigidos: 1, conferidos: 0 },
        { camada: 4, exigidos: 2, conferidos: 0 },
      ],
    });
  });

  it('item dispensado não conta, e a camada sem item exigido some', () => {
    const f = ficha();
    f.dispensarItem('caf', 'Não se aplica', t0, 'tec-1');
    const p = f.checklist.prontidao();
    expect(p.exigidos).toBe(6);
    expect(p.camadas.map((c) => c.camada)).toEqual([1, 3, 4]);
  });

  it('fica pronta quando todos os exigidos estão conferidos ou dispensados', () => {
    const f = ficha();
    f.dispensarItem('caf', 'Não se aplica', t0, 'tec-1');
    for (const id of TODOS.filter((i) => i !== 'caf')) f.atualizarDocumento(id, 'conferido', t0);
    expect(f.checklist.prontidao()).toMatchObject({ pronta: true, exigidos: 6, conferidos: 6 });
  });

  it('sem nenhum item exigido não está pronta', () => {
    const f = ficha();
    for (const id of TODOS) f.dispensarItem(id, 'Teste', t0, 'tec-1');
    expect(f.checklist.prontidao()).toMatchObject({ pronta: false, exigidos: 0, camadas: [] });
  });
});

describe('temPendencia', () => {
  const comProblema = () => {
    const f = ficha();
    f.atualizarDocumento('cpf', 'conferido', t0);
    f.atualizarDocumento('car', 'irregular', t0, 'CAR suspenso');
    return f.checklist;
  };

  it('pendência é item exigido ainda não conferido', () => {
    expect(comProblema().temPendencia({ requisitoId: 'car' })).toBe(true);
    expect(comProblema().temPendencia({ requisitoId: 'cpf' })).toBe(false);
  });

  it('filtra pela situação, com ou sem o documento', () => {
    const c = comProblema();
    expect(c.temPendencia({ requisitoId: 'car', situacao: 'irregular' })).toBe(true);
    expect(c.temPendencia({ requisitoId: 'car', situacao: 'pendente' })).toBe(false);
    expect(c.temPendencia({ situacao: 'irregular' })).toBe(true);
    expect(c.temPendencia({ situacao: 'enviado' })).toBe(false);
  });

  it('item dispensado não é pendência', () => {
    const f = ficha();
    f.dispensarItem('car', 'Não se aplica', t0, 'tec-1');
    expect(f.checklist.temPendencia({ requisitoId: 'car' })).toBe(false);
  });

  it('item avulso, fora do catálogo, só entra no filtro por situação', () => {
    const f = ficha();
    for (const id of TODOS) f.dispensarItem(id, 'Teste', t0, 'tec-1');
    f.acrescentarItemAvulso(
      { id: 'termo', nome: 'Termo', nomeSimples: 'o termo', camada: 3 },
      t0,
      'tec-1',
    );
    f.atualizarDocumento('termo', 'irregular', t0, 'Sem assinatura');
    expect(f.checklist.temPendencia({ situacao: 'irregular' })).toBe(true);
    expect(f.checklist.temPendencia({ requisitoId: 'termo' })).toBe(false);
  });

  it('requisito que a ficha não tem não é pendência dela', () => {
    expect(comProblema().temPendencia({ requisitoId: 'outro' })).toBe(false);
  });
});

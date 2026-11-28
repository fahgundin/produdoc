import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { ModeloDeChecklist, escolherModelo, type DadosNovoModelo } from './modelo-de-checklist';
import { omitir } from './validacoes';

const t0 = new Date('2026-11-28T12:00:00Z');
const t1 = new Date('2026-12-05T12:00:00Z');
const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const dados = (extra: Partial<DadosNovoModelo> = {}): DadosNovoModelo => ({
  id: 'pronaf-custeio-mt',
  nome: 'Pronaf custeio — MT',
  descricao: 'Custeio da safra',
  uf: 'mt',
  linhaDeCredito: 'pronaf-custeio',
  requisitoIds: ['cpf', 'car'],
  revisadoPor: 'adm-coop',
  agora: t0,
  ...extra,
});

describe('ModeloDeChecklist', () => {
  it('agrupa requisitos em ordem, para uma UF e uma linha de crédito', () => {
    const m = ModeloDeChecklist.criar(dados());
    expect(m.dados).toMatchObject({
      uf: 'MT',
      linhaDeCredito: 'pronaf-custeio',
      requisitoIds: ['cpf', 'car'],
    });
    expect([m.ativo, m.revisadoEm, m.revisadoPor]).toEqual([true, t0, 'adm-coop']);
  });

  it.each([
    [{ nome: ' ' }, 'NOME_INVALIDO'],
    [{ uf: 'Mato Grosso' }, 'UF_INVALIDA'],
    [{ linhaDeCredito: 'Pronaf Custeio' }, 'LINHA_DE_CREDITO_INVALIDA'],
    [{ requisitoIds: [] }, 'MODELO_SEM_REQUISITOS'],
    [{ requisitoIds: [' '] }, 'MODELO_SEM_REQUISITOS'],
    [{ requisitoIds: ['cpf', 'cpf'] }, 'REQUISITO_REPETIDO'],
    [{ revisadoPor: '' }, 'REVISOR_OBRIGATORIO'],
    [{ id: '' }, 'ID_OBRIGATORIO'],
  ])('recusa dados inválidos %o', (extra, codigo) => {
    expect(() => ModeloDeChecklist.criar(dados(extra))).toThrow(erro(codigo));
  });

  it('revisar muda o conteúdo e registra quem e quando; null apaga a linha', () => {
    const m = ModeloDeChecklist.criar(dados());
    m.revisar(
      { nome: 'Pronaf custeio — MT (2027)', requisitoIds: ['cpf'], linhaDeCredito: null },
      'tec',
      t1,
    );
    expect(m.dados).toMatchObject({ nome: 'Pronaf custeio — MT (2027)', requisitoIds: ['cpf'] });
    expect(m.dados.linhaDeCredito).toBeUndefined();
    expect([m.revisadoEm, m.revisadoPor]).toEqual([t1, 'tec']);
    m.revisar({ uf: 'pa', descricao: 'x' }, 'tec', t1);
    expect(m.dados).toMatchObject({ uf: 'PA', descricao: 'x' });
  });

  it('revisão inválida não muda nada', () => {
    const m = ModeloDeChecklist.criar(dados());
    expect(() => m.revisar({ requisitoIds: [] }, 'tec', t1)).toThrow(erro('MODELO_SEM_REQUISITOS'));
    expect(() => m.revisar({ nome: 'x' }, ' ', t1)).toThrow(erro('REVISOR_OBRIGATORIO'));
    expect(m.dados.requisitoIds).toEqual(['cpf', 'car']);
  });

  it('inativar e reativar; recusa situação desconhecida', () => {
    const m = ModeloDeChecklist.criar(dados());
    m.alterarSituacao('inativo', 'adm', t1);
    expect([m.situacao, m.ativo, m.revisadoPor]).toEqual(['inativo', false, 'adm']);
    expect(() => m.alterarSituacao('x' as never, 'adm', t1)).toThrow(erro('SITUACAO_INVALIDA'));
  });

  it('foto e restaurar são inversos', () => {
    const m = ModeloDeChecklist.criar(dados());
    expect(ModeloDeChecklist.restaurar(m.foto()).foto()).toEqual(m.foto());
  });
});

describe('escolherModelo', () => {
  const geral = ModeloDeChecklist.criar(dados({ id: 'b-geral', nome: 'Geral MT' }));
  const geralSemLinha = ModeloDeChecklist.criar(
    omitir(dados({ id: 'a-geral', nome: 'Geral MT' }), 'linhaDeCredito'),
  );
  const outraUf = ModeloDeChecklist.criar(dados({ id: 'pa', uf: 'PA' }));

  it('prefere o modelo da linha de crédito da ficha; senão, o geral da UF', () => {
    const modelos = [outraUf, geralSemLinha, geral];
    expect(escolherModelo(modelos, { uf: 'MT', linhaDeCredito: 'pronaf-custeio' })?.id).toBe(
      'b-geral',
    );
    expect(escolherModelo(modelos, { uf: 'MT', linhaDeCredito: 'outra-linha' })?.id).toBe(
      'a-geral',
    );
    expect(escolherModelo(modelos, { uf: 'mt' })?.id).toBe('a-geral');
  });

  it('ignora modelo inativo e UF sem modelo', () => {
    geralSemLinha.alterarSituacao('inativo', 'adm', t1);
    expect(escolherModelo([geralSemLinha, outraUf], { uf: 'MT' })).toBeUndefined();
    expect(escolherModelo([geral], { uf: 'RS' })).toBeUndefined();
  });
});

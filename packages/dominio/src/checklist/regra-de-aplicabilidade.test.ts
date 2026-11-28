import { describe, expect, it } from 'vitest';
import type { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import {
  criarRegra,
  regraAplica,
  regrasAplicam,
  type PerfilDaFicha,
} from './regra-de-aplicabilidade';
import { omitir } from './validacoes';

const erro = (codigo: string) => expect.objectContaining({ codigo }) as ErroDeDominio;

const perfil = (extra: Partial<PerfilDaFicha> = {}): PerfilDaFicha => ({
  uf: 'MT',
  municipio: 'Poconé',
  atividades: ['pecuaria-de-leite'],
  tipoDePosse: 'arrendada',
  areaHectares: 18,
  linhaDeCredito: 'pronaf-custeio',
  ...extra,
});

describe('criarRegra', () => {
  it('normaliza UF, linha de crédito e repetidos', () => {
    expect(
      criarRegra({
        ufs: [' mt', 'MT', 'pa'],
        linhasDeCredito: [' Pronaf-Custeio '],
        tiposDePosse: ['arrendada', 'arrendada'],
      }),
    ).toEqual({
      ufs: ['MT', 'PA'],
      linhasDeCredito: ['pronaf-custeio'],
      tiposDePosse: ['arrendada'],
    });
  });

  it.each([
    [{}, 'REGRA_INVALIDA'],
    [{ tiposDePosse: [] }, 'REGRA_INVALIDA'],
    [{ tiposDePosse: ['grilada' as never] }, 'TIPO_DE_POSSE_INVALIDO'],
    [{ atividades: ['mineracao' as never] }, 'ATIVIDADE_INVALIDA'],
    [{ ufs: ['Mato Grosso'] }, 'UF_INVALIDA'],
    [{ municipios: [' '] }, 'REGRA_INVALIDA'],
    [{ linhasDeCredito: ['Pronaf Custeio!'] }, 'LINHA_DE_CREDITO_INVALIDA'],
    [{ areaMinimaHectares: -1 }, 'FAIXA_DE_AREA_INVALIDA'],
    [{ areaMaximaHectares: Number.NaN }, 'FAIXA_DE_AREA_INVALIDA'],
    [{ areaMinimaHectares: 10, areaMaximaHectares: 10 }, 'FAIXA_DE_AREA_INVALIDA'],
  ])('recusa regra inválida %o', (regra, codigo) => {
    expect(() => criarRegra(regra)).toThrow(erro(codigo));
  });
});

describe('regraAplica', () => {
  it('tipo de posse: arrendatário recebe a regra, proprietário não, posse desconhecida não', () => {
    const regra = criarRegra({ tiposDePosse: ['arrendada'] });
    expect(regraAplica(regra, perfil())).toBe(true);
    expect(regraAplica(regra, perfil({ tipoDePosse: 'propria' }))).toBe(false);
    expect(regraAplica(regra, omitir(perfil(), 'tipoDePosse'))).toBe(false);
  });

  it('atividade produtiva: basta uma das atividades da família', () => {
    const regra = criarRegra({ atividades: ['apicultura', 'pecuaria-de-leite'] });
    expect(regraAplica(regra, perfil())).toBe(true);
    expect(regraAplica(regra, perfil({ atividades: ['horticultura'] }))).toBe(false);
    expect(regraAplica(regra, perfil({ atividades: [] }))).toBe(false);
  });

  it('UF e município (sem diferença de acento ou caixa)', () => {
    expect(regraAplica(criarRegra({ ufs: ['MT'] }), perfil({ uf: 'mt' }))).toBe(true);
    expect(regraAplica(criarRegra({ ufs: ['PA'] }), perfil())).toBe(false);
    const regra = criarRegra({ municipios: ['POCONE', 'Cáceres'] });
    expect(regraAplica(regra, perfil())).toBe(true);
    expect(regraAplica(regra, perfil({ municipio: 'Cuiabá' }))).toBe(false);
  });

  it('faixa de área: mínima entra, máxima não; sem área informada não aplica', () => {
    const faixa = criarRegra({ areaMinimaHectares: 10, areaMaximaHectares: 20 });
    expect(regraAplica(faixa, perfil({ areaHectares: 10 }))).toBe(true);
    expect(regraAplica(faixa, perfil({ areaHectares: 19.9 }))).toBe(true);
    expect(regraAplica(faixa, perfil({ areaHectares: 20 }))).toBe(false);
    expect(regraAplica(faixa, perfil({ areaHectares: 9 }))).toBe(false);
    expect(regraAplica(faixa, omitir(perfil(), 'areaHectares'))).toBe(false);
    expect(regraAplica(criarRegra({ areaMinimaHectares: 5 }), perfil())).toBe(true);
    expect(regraAplica(criarRegra({ areaMaximaHectares: 5 }), perfil())).toBe(false);
  });

  it('linha de crédito pretendida', () => {
    const regra = criarRegra({ linhasDeCredito: ['pronaf-custeio'] });
    expect(regraAplica(regra, perfil())).toBe(true);
    expect(regraAplica(regra, perfil({ linhaDeCredito: 'pronaf-mais-alimentos' }))).toBe(false);
    expect(regraAplica(regra, omitir(perfil(), 'linhaDeCredito'))).toBe(false);
  });

  it('todos os critérios da regra precisam ser atendidos (E)', () => {
    const regra = criarRegra({ tiposDePosse: ['arrendada'], ufs: ['PA'] });
    expect(regraAplica(regra, perfil())).toBe(false);
  });
});

describe('regrasAplicam', () => {
  it('sem regras vale para todas as fichas; com regras, basta uma valer (OU)', () => {
    expect(regrasAplicam([], perfil())).toBe(true);
    const regras = [criarRegra({ tiposDePosse: ['propria'] }), criarRegra({ ufs: ['MT'] })];
    expect(regrasAplicam(regras, perfil())).toBe(true);
    expect(regrasAplicam(regras, perfil({ uf: 'PA' }))).toBe(false);
  });
});

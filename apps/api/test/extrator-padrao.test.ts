import { afterEach, describe, expect, it } from 'vitest';
import { ExtratorComReserva } from '../src/adaptadores/saida/extrator-com-reserva';
import { ExtratorPorRegras } from '../src/adaptadores/saida/extrator-por-regras';
import { montarApp } from '../src/composicao';

const ANTES = {
  chave: process.env.ANTHROPIC_API_KEY,
  flag: process.env.EXTRACAO_COM_CLAUDE,
};

afterEach(() => {
  for (const [nome, valor] of [
    ['ANTHROPIC_API_KEY', ANTES.chave],
    ['EXTRACAO_COM_CLAUDE', ANTES.flag],
  ] as const) {
    if (valor === undefined) delete process.env[nome];
    else process.env[nome] = valor;
  }
});

const extratorDaComposicao = () => montarApp({ log: false }).dependencias.extrator;

describe('extrator padrão da composição (sem consentimento registrado, #9)', () => {
  it('sem chave: regras', () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.EXTRACAO_COM_CLAUDE;
    expect(extratorDaComposicao()).toBeInstanceOf(ExtratorPorRegras);
  });

  it('só a chave, sem o indicador explícito: continua nas regras (nada vai ao provedor)', () => {
    process.env.ANTHROPIC_API_KEY = 'chave-falsa-de-teste';
    delete process.env.EXTRACAO_COM_CLAUDE;
    expect(extratorDaComposicao()).toBeInstanceOf(ExtratorPorRegras);
  });

  it('só o indicador, sem chave: regras', () => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.EXTRACAO_COM_CLAUDE = 'sim';
    expect(extratorDaComposicao()).toBeInstanceOf(ExtratorPorRegras);
  });

  it('chave e indicador: Claude com as regras como reserva', () => {
    process.env.ANTHROPIC_API_KEY = 'chave-falsa-de-teste';
    process.env.EXTRACAO_COM_CLAUDE = 'sim';
    expect(extratorDaComposicao()).toBeInstanceOf(ExtratorComReserva);
  });
});

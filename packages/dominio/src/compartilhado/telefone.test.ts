import { describe, expect, it } from 'vitest';
import { Telefone } from './telefone';

describe('Telefone', () => {
  it('normaliza para 55 + DDD + número', () => {
    expect(Telefone.criar('(65) 99999-0001').valor).toBe('5565999990001');
    expect(Telefone.criar('+55 65 99999-0001').valor).toBe('5565999990001');
  });

  it.each(['6533330000', '5565333300001', 'abc'])('recusa %s', (entrada) => {
    expect(() => Telefone.criar(entrada)).toThrow('Telefone celular inválido');
  });

  it('aceita celular sem o nono dígito, mantendo a forma recebida', () => {
    expect(Telefone.criar('556599990001').valor).toBe('556599990001');
    expect(Telefone.criar('(65) 9999-0001').valor).toBe('556599990001');
  });

  it('com e sem o nono dígito são formas do mesmo número', () => {
    const formas = ['5565999990001', '556599990001'];
    expect(Telefone.criar('5565999990001').formas).toEqual(formas);
    expect(Telefone.criar('556599990001').formas).toEqual(formas);
  });

  it('número que nunca existiu sem o nono dígito tem uma forma só', () => {
    expect(Telefone.criar('5565912340001').formas).toEqual(['5565912340001']);
  });
});

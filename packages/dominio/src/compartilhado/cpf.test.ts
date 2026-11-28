import { describe, expect, it } from 'vitest';
import { Cpf } from './cpf';
import { ErroDeDominio } from './erro-de-dominio';

describe('Cpf', () => {
  it('aceita CPF válido com ou sem pontuação e guarda só os dígitos', () => {
    expect(Cpf.criar('529.982.247-25').valor).toBe('52998224725');
    expect(Cpf.criar('52998224725').valor).toBe('52998224725');
  });

  it.each(['529.982.247-24', '111.111.111-11', '123', ''])('recusa %s', (entrada) => {
    expect(() => Cpf.criar(entrada)).toThrow(ErroDeDominio);
  });

  it('formata e mascara para exibição', () => {
    const cpf = Cpf.criar('52998224725');
    expect(cpf.formatado()).toBe('529.982.247-25');
    expect(cpf.mascarado()).toBe('***.982.247-**');
  });
});

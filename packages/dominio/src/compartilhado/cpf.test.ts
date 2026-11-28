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

  describe('mascararEmTexto', () => {
    it.each([
      ['meu cpf é 529.982.247-25, obrigado', 'meu cpf é ***.982.247-**, obrigado'],
      ['52998224725', '***.982.247-**'],
      ['529 982 247 25', '***.982.247-**'],
      ['529.982.24725', '***.982.247-**'],
      ['529.982.247-24 (digitado errado)', '***.982.247-** (digitado errado)'],
      [
        'o meu é 52998224725 e o dela 111.444.777-35',
        'o meu é ***.982.247-** e o dela ***.444.777-**',
      ],
    ])('%s', (entrada, esperado) => {
      expect(Cpf.mascararEmTexto(entrada)).toBe(esperado);
    });

    it('deixa quieto o que não parece CPF', () => {
      const texto = 'Tenho 18 hectares, telefone 5565999990001, CEP 78.280-000 e RG 1234567';
      expect(Cpf.mascararEmTexto(texto)).toBe(texto);
    });
  });
});

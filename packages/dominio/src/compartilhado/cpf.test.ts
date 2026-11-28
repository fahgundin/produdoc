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

describe('Cpf.procurarEmTexto', () => {
  it.each([
    '529.982.247-25',
    'meu cpf é 529 982 247 25, viu',
    '5 2 9, 9 8 2, 2 4 7, 2 5.',
    'cinco dois nove nove oito dois dois quatro sete dois cinco',
    'É cinco, dois, nove, nove, oito, dois, dois, quatro, sete, traço dois, cinco.',
    'meu telefone é 65 99999 0000 e o cpf 52998224725',
  ])('acha o CPF em "%s"', (texto) => {
    expect(Cpf.procurarEmTexto(texto)).toEqual({ cpf: Cpf.criar('52998224725') });
  });

  it.each([
    '529.982.247-26',
    'meu cpf é 529 982 247',
    'um dois três quatro cinco seis sete oito nove',
  ])('marca como tentativa inválida: "%s"', (texto) => {
    expect(Cpf.procurarEmTexto(texto)).toEqual({ invalido: true });
  });

  it.each(['tenho 20 hectares', 'tenho um filho e duas vacas', 'oi'])('ignora "%s"', (texto) => {
    expect(Cpf.procurarEmTexto(texto)).toBeUndefined();
  });
});

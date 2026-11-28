import { describe, expect, it } from 'vitest';
import { nomeCompletoNoTexto } from './nome-falado';

describe('nomeCompletoNoTexto', () => {
  it.each([
    ['JOSÉ DA SILVA', 'José da Silva'],
    ["Meu nome é Ana D'Ávila.", "Ana D'ávila"],
    ['é Maria Exemplo', 'Maria Exemplo'],
  ])('lê "%s"', (texto, nome) => {
    expect(nomeCompletoNoTexto(texto)).toBe(nome);
  });

  it.each([
    '',
    'Zé',
    'bom dia',
    'da silva',
    'José 123',
    'um dois três quatro cinco seis sete oito nove',
  ])('recusa "%s"', (texto) => {
    expect(nomeCompletoNoTexto(texto)).toBeUndefined();
  });
});

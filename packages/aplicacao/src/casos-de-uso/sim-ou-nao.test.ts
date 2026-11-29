import { describe, expect, it } from 'vitest';
import { simOuNao } from './sim-ou-nao';

describe('simOuNao', () => {
  it.each([
    'sim',
    'Sim, sim.',
    'Pode ser',
    'pode',
    'isso',
    'isso mesmo!',
    'é isso aí',
    'tá certo',
    'Está certo.',
    'tá tudo certinho sim',
    'claro',
    'claro que sim',
    'uhum',
    'aham',
    'sim senhor',
    'correto',
    'confirmo',
    'sim, tá certo',
  ])('"%s" é sim', (t) => expect(simOuNao(t)).toBe('sim'));

  it.each([
    'não',
    'Não.',
    'não, não',
    'tá errado',
    'não tá certo',
    'não, está errado',
    'negativo',
    'de jeito nenhum',
    'o nome tá errado',
    'o CPF está errado',
    'errado',
  ])('"%s" é não', (t) => expect(simOuNao(t)).toBe('nao'));

  it.each([
    'talvez',
    'não sei',
    'como assim?',
    'pode ser?',
    'quanto custa isso',
    'acho que sim, mas não tenho certeza',
    'pode mandar um técnico',
    'não, são 30 hectares',
    'sim não',
    '',
  ])('"%s" não é resposta', (t) => expect(simOuNao(t)).toBeUndefined());
});

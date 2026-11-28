import type { SituacaoDeDocumento } from '@produdoc/dominio';
import { describe, expect, it } from 'vitest';
import { INSTANTE, novaFicha } from '../testes/cenario';
import { textoDoProximoPasso } from './textos';

const comTodos = (situacao: SituacaoDeDocumento) => {
  const ficha = novaFicha({ id: 'f1', telefone: '65999990001', nomeResponsavel: 'Ana Exemplo' });
  for (const d of ficha.documentos) ficha.atualizarDocumento(d.tipo, situacao, INSTANTE);
  return ficha;
};

describe('textoDoProximoPasso', () => {
  it.each([
    ['todos enviados', comTodos('enviado')],
    [
      'enviados e conferidos',
      (() => {
        const ficha = comTodos('conferido');
        ficha.atualizarDocumento('car', 'enviado', INSTANTE);
        return ficha;
      })(),
    ],
  ])('%s: diz que a conferência é com o técnico, sem pedir reenvio', (_caso, ficha) => {
    const texto = textoDoProximoPasso(ficha);
    expect(texto).toContain('aguardando a conferência');
    expect(texto).toContain('Agora é com o técnico');
    expect(texto).toContain('não precisa mandar de novo');
    expect(texto).not.toMatch(/já conferiu|em dia/);
  });

  it('pendente com enviado: segue pedindo o pendente', () => {
    const ficha = comTodos('enviado');
    ficha.atualizarDocumento('caf', 'pendente', INSTANTE);
    expect(textoDoProximoPasso(ficha)).toContain('o próximo passo é o CAF');
  });

  it('irregular com enviado: o problema vem primeiro', () => {
    const ficha = comTodos('enviado');
    ficha.atualizarDocumento('car', 'irregular', INSTANTE, 'CAR suspenso');
    expect(textoDoProximoPasso(ficha)).toContain('tem um problema com o CAR');
  });

  it('todos conferidos: não promete crédito nem regularidade ambiental', () => {
    const texto = textoDoProximoPasso(comTodos('conferido'));
    expect(texto).toContain('o técnico já conferiu os documentos da lista');
    expect(texto).toContain('não é a aprovação do crédito');
    expect(texto).not.toMatch(/em dia|regular|aguardando/);
  });
});

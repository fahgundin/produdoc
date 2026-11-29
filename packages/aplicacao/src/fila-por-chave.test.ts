import { describe, expect, it } from 'vitest';
import { FilaPorChave } from './fila-por-chave';

/** Tarefas que só terminam quando o teste manda. */
const controladas = () => {
  const iniciadas: string[] = [];
  const soltar = new Map<string, () => void>();
  const tarefa = (nome: string) => () =>
    new Promise<string>((resolver) => {
      iniciadas.push(nome);
      soltar.set(nome, () => resolver(nome));
    });
  /** Deixa as promessas pendentes andarem (a aplicação não usa relógio nem Node). */
  const assentar = async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  };
  const terminar = async (nome: string) => {
    soltar.get(nome)!();
    await assentar();
  };
  return { iniciadas, tarefa, terminar, assentar };
};

describe('FilaPorChave', () => {
  it('chaves diferentes rodam juntas, até o teto', async () => {
    const t = controladas();
    const fila = new FilaPorChave(2);
    const todas = ['a', 'b', 'c'].map((c) => fila.executar(c, t.tarefa(c)));
    await t.assentar();
    expect(t.iniciadas).toEqual(['a', 'b']);
    await t.terminar('b');
    expect(t.iniciadas).toEqual(['a', 'b', 'c']);
    await t.terminar('a');
    await t.terminar('c');
    expect(await Promise.all(todas)).toEqual(['a', 'b', 'c']);
  });

  it('a mesma chave roda em ordem, uma por vez, sem ocupar a vaga de outra', async () => {
    const t = controladas();
    const fila = new FilaPorChave(2);
    void fila.executar('a', t.tarefa('a1'));
    void fila.executar('a', t.tarefa('a2'));
    void fila.executar('b', t.tarefa('b1'));
    await t.assentar();
    expect(t.iniciadas).toEqual(['a1', 'b1']);
    await t.terminar('a1');
    expect(t.iniciadas).toEqual(['a1', 'b1', 'a2']);
  });

  it('falha devolve o erro a quem pediu e não trava a chave nem a vaga', async () => {
    const fila = new FilaPorChave(1);
    const falha = fila.executar('a', async () => {
      throw new Error('quebrou');
    });
    const depois = fila.executar('a', async () => 'ok');
    await expect(falha).rejects.toThrow('quebrou');
    expect(await depois).toBe('ok');
  });

  it.each([0, -1, 1.5])('recusa teto %s', (teto) => {
    expect(() => new FilaPorChave(teto)).toThrow();
  });
});

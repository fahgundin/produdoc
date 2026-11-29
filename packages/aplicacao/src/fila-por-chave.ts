/**
 * Fila em memória: tarefas da mesma chave rodam em ordem, uma por vez; chaves diferentes rodam juntas,
 * até `simultaneas`. Quem espera a vez da própria chave não ocupa vaga. A falha de uma tarefa volta
 * para quem a pediu e não trava as seguintes. Vale só dentro deste processo.
 */
export class FilaPorChave {
  private readonly ultimas = new Map<string, Promise<unknown>>();
  private readonly esperandoVaga: (() => void)[] = [];
  private livres: number;

  constructor(simultaneas: number) {
    if (!Number.isInteger(simultaneas) || simultaneas < 1) {
      throw new Error('o número de tarefas simultâneas precisa ser um inteiro maior que zero');
    }
    this.livres = simultaneas;
  }

  executar<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
    const anterior = this.ultimas.get(chave) ?? Promise.resolve();
    const atual = anterior.then(() => this.comVaga(tarefa));
    const fim = atual.then(
      () => undefined,
      () => undefined,
    );
    this.ultimas.set(chave, fim);
    void fim.then(() => {
      if (this.ultimas.get(chave) === fim) this.ultimas.delete(chave);
    });
    return atual;
  }

  private async comVaga<T>(tarefa: () => Promise<T>): Promise<T> {
    if (this.livres > 0) this.livres -= 1;
    else await new Promise<void>((liberar) => this.esperandoVaga.push(liberar));
    try {
      return await tarefa();
    } finally {
      // A vaga passa direto para quem esperava há mais tempo.
      const proxima = this.esperandoVaga.shift();
      if (proxima) proxima();
      else this.livres += 1;
    }
  }
}

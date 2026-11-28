import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { INTENCOES, type ClassificadorDeIntencao, type Intencao } from '@produdoc/aplicacao';

export interface OpcoesDoClassificadorLocal {
  /** Interpretador com o pacote llama-cpp-python instalado. */
  python: string;
  script: string;
  /** Arquivo GGUF. */
  modelo: string;
  /** Inclui a carga do modelo na primeira fala. */
  tempoLimiteMs?: number;
}

interface Processo {
  filho: ChildProcessWithoutNullStreams;
  proximaLinha: () => Promise<string>;
}

/**
 * Classifica na própria máquina (ADR 0015). O processo Python fica de pé com o modelo carregado e
 * atende uma fala por vez; se falhar ou demorar, é encerrado e sobe de novo no pedido seguinte.
 */
export class ClassificadorLocal implements ClassificadorDeIntencao {
  private processo: Processo | undefined;
  private fila: Promise<unknown> = Promise.resolve();

  constructor(private readonly opcoes: OpcoesDoClassificadorLocal) {}

  classificar(texto: string): Promise<Intencao | undefined> {
    const pedido = this.fila.then(() => this.perguntar(texto));
    this.fila = pedido.catch(() => undefined);
    return pedido;
  }

  encerrar(): void {
    this.processo?.filho.kill();
    this.processo = undefined;
  }

  private async perguntar(texto: string): Promise<Intencao | undefined> {
    let prazo: NodeJS.Timeout | undefined;
    try {
      const processo = (this.processo ??= this.subir());
      processo.filho.stdin.write(`${JSON.stringify({ texto })}\n`);
      const linha = await Promise.race([
        processo.proximaLinha(),
        new Promise<never>((_, rejeitar) => {
          prazo = setTimeout(
            () => rejeitar(new Error('tempo esgotado')),
            this.opcoes.tempoLimiteMs ?? 60_000,
          );
        }),
      ]);
      const { intencao } = JSON.parse(linha) as { intencao?: unknown };
      const nome = String(intencao).replace('_', '-');
      return INTENCOES.find((i) => i === nome);
    } catch (erro) {
      this.encerrar();
      // Só o nome do erro: a mensagem pode citar a fala.
      console.error(`[intencao] falhou (${(erro as Error).name})`);
      throw new Error('não foi possível classificar a intenção', { cause: erro });
    } finally {
      clearTimeout(prazo);
    }
  }

  private subir(): Processo {
    const { python, script, modelo } = this.opcoes;
    // stderr é descartado: pode trazer trechos da fala.
    const filho = spawn(python, ['-u', script, modelo], { stdio: ['pipe', 'pipe', 'ignore'] });
    const linhas = createInterface({ input: filho.stdout })[Symbol.asyncIterator]();
    const falha = new Promise<never>((_, rejeitar) => filho.once('error', rejeitar));
    falha.catch(() => undefined);
    filho.stdin.on('error', () => undefined);
    return {
      filho: filho as unknown as ChildProcessWithoutNullStreams,
      proximaLinha: async () => {
        const lida = await Promise.race([linhas.next(), falha]);
        if (lida.done) throw new Error('o processo terminou');
        return lida.value;
      },
    };
  }
}

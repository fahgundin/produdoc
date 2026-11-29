import { FilaPorChave, type Transcritor } from '@produdoc/aplicacao';

/**
 * Uma transcrição por vez, mesmo com atendimentos em paralelo (#117): cada uma sobe um processo com o
 * modelo carregado, e a máquina não tem memória para vários.
 */
export class TranscritorEmFila implements Transcritor {
  private readonly fila = new FilaPorChave(1);

  constructor(private readonly transcritor: Transcritor) {}

  transcrever(referenciaDoAudio: string) {
    return this.fila.executar('transcricao', () => this.transcritor.transcrever(referenciaDoAudio));
  }
}

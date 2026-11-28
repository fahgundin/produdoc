import type { Mensageiro } from '@produdoc/aplicacao';

/**
 * Mensageiro de desenvolvimento: só registra no log (sem o conteúdo da mensagem). Substituir por um adaptador da
 * WhatsApp Cloud API (issue própria), sem mudar casos de uso.
 */
export class MensageiroConsole implements Mensageiro {
  readonly historico: { telefone: string; texto: string; em: Date }[] = [];

  constructor(private readonly log: (msg: string) => void = console.log) {}

  async enviarTexto(telefone: string, texto: string): Promise<void> {
    this.historico.push({ telefone, texto, em: new Date() });
    // Só o tamanho: o texto pode ter CPF e dados da família (AGENTS.md, seção 6).
    this.log(
      `[whatsapp → ${telefone.slice(0, 4)}*****${telefone.slice(-2)}] mensagem de ${texto.length} caracteres`,
    );
  }
}

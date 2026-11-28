import type { Mensageiro } from '@produdoc/aplicacao';

/**
 * Mensageiro de desenvolvimento: só registra no log. Substituir por um adaptador da
 * WhatsApp Cloud API (issue própria), sem mudar casos de uso.
 */
export class MensageiroConsole implements Mensageiro {
  readonly historico: { telefone: string; texto: string; em: Date }[] = [];

  constructor(private readonly log: (msg: string) => void = console.log) {}

  async enviarTexto(telefone: string, texto: string): Promise<void> {
    this.historico.push({ telefone, texto, em: new Date() });
    this.log(`[whatsapp → ${telefone.slice(0, 4)}*****${telefone.slice(-2)}] ${texto}`);
  }
}

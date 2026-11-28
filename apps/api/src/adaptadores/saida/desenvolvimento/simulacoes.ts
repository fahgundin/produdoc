import type { Mensageiro, Transcritor } from '@produdoc/aplicacao';
import type { Conversas, Simulacoes } from '../../../desenvolvimento/estado';

/**
 * Mensageiro de desenvolvimento: NUNCA envia nada de verdade. Guarda as respostas na conversa
 * simulada, para o painel de debug mostrar, e pode simular falha de envio.
 */
export class MensageiroDeDesenvolvimento implements Mensageiro {
  constructor(
    private readonly simulacoes: Simulacoes,
    private readonly conversas: Conversas,
    private readonly agora = () => new Date(),
  ) {}

  async enviarTexto(telefone: string, texto: string): Promise<void> {
    if (this.simulacoes.falhaNoEnvio) throw new Error('Falha simulada no envio da mensagem');
    this.conversas.registrar({ telefone, direcao: 'enviada', texto, em: this.agora() });
  }
}

/**
 * Transcritor de desenvolvimento: devolve o "texto falado" informado no debug para cada áudio simulado,
 * e pode simular o serviço fora do ar.
 */
export class TranscritorDeDesenvolvimento implements Transcritor {
  private readonly falas = new Map<string, string>();
  private n = 0;

  constructor(private readonly simulacoes: Simulacoes) {}

  /** Registra um áudio simulado e devolve a referência dele. */
  registrarAudio(textoFalado: string): string {
    this.n += 1;
    const referencia = `audio-simulado-${this.n}`;
    this.falas.set(referencia, textoFalado);
    return referencia;
  }

  async transcrever(referenciaDoAudio: string): Promise<string> {
    if (this.simulacoes.transcricaoIndisponivel)
      throw new Error('Transcrição indisponível (simulada)');
    return this.falas.get(referenciaDoAudio) ?? '[áudio simulado sem texto]';
  }
}

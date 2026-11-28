import type { Mensageiro } from '@produdoc/aplicacao';
import type { NumeroPermitido } from '../../numeros-permitidos';

/**
 * Última barreira antes do envio (#66): nenhuma mensagem (resposta, aviso ou convite do painel) sai para
 * número fora da lista. A recusa rejeita a promessa, como qualquer falha de envio, sem expor o telefone.
 */
export class MensageiroRestrito implements Mensageiro {
  constructor(
    private readonly envio: Mensageiro,
    private readonly permitido: NumeroPermitido,
  ) {}

  async enviarTexto(telefone: string, texto: string): Promise<void> {
    if (!this.permitido(telefone)) throw new Error('Número fora da lista de permitidos');
    await this.envio.enviarTexto(telefone, texto);
  }
}

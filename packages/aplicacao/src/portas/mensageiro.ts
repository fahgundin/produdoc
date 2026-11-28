/** Porta de saída: envio de mensagens ao agricultor (Evolution API, ou fake em dev/teste). */
export interface Mensageiro {
  /**
   * `telefone` é `55DDDNÚMERO`, com ou sem o nono dígito; envia ao identificador recebido.
   * Falha no envio rejeita a promessa, sem nova tentativa.
   */
  enviarTexto(telefone: string, texto: string): Promise<void>;
}

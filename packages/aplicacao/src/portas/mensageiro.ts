/** Porta de saída: envio de mensagens ao agricultor (WhatsApp Cloud API, ou fake em dev/teste). */
export interface Mensageiro {
  enviarTexto(telefone: string, texto: string): Promise<void>;
}

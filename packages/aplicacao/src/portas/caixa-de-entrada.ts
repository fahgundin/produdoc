import type { MensagemRecebida } from '../casos-de-uso/atender-mensagem-whatsapp';

export type EstadoDaEntrada = 'recebida' | 'em-processamento' | 'concluida' | 'falhou' | 'esgotada';

export interface EntradaDaCaixa {
  /** Identifica a entrega: instância + `key.id` do provedor. Dois recebimentos com a mesma chave são a mesma mensagem. */
  chave: string;
  /** Some quando a entrada é concluída: o conteúdo já está na ficha e não deve ficar duplicado aqui. */
  mensagem?: MensagemRecebida;
  estado: EstadoDaEntrada;
  tentativas: number;
  proximaTentativaEm: Date | null;
  /** Só o tipo do erro, nunca a mensagem (pode trazer telefone ou trecho da fala). */
  erro?: string;
  recebidaEm: Date;
  atualizadaEm: Date;
}

/**
 * Porta de saída: registro durável das mensagens que chegaram pelo webhook (#47).
 * Garante:
 * - `registrar` é atômico e idempotente por `chave`, inclusive com chamadas concorrentes: só uma
 *   devolve `'nova'`;
 * - `reivindicar` é atômico: só uma chamada leva a entrada de `recebida` (ou `falhou` já vencida) para
 *   `em-processamento`, e soma uma tentativa;
 * - `concluir` apaga o conteúdo da mensagem; `falhar` com `proximaTentativaEm: null` marca `esgotada`;
 * - `remetente` devolve o telefone da mensagem guardada, sem reivindicá-la; `undefined` se a chave não
 *   existe ou o conteúdo já foi apagado;
 * - nada se perde em silêncio: entrada esgotada continua listável (`esgotadas`) até alguém autorizado
 *   a reabrir.
 */
export interface CaixaDeEntrada {
  registrar(chave: string, mensagem: MensagemRecebida, agora: Date): Promise<'nova' | 'repetida'>;
  reivindicar(chave: string, agora: Date): Promise<EntradaDaCaixa | undefined>;
  remetente(chave: string): Promise<string | undefined>;
  concluir(chave: string, agora: Date): Promise<void>;
  falhar(chave: string, erro: string, proximaTentativaEm: Date | null, agora: Date): Promise<void>;
  /**
   * Entrada presa em `em-processamento` desde antes de `limite` (a API reiniciou no meio) volta para
   * `recebida`, ou vai para `esgotada` se já gastou `maxTentativas`. Devolve as chaves tocadas.
   */
  recuperarInterrompidas(limite: Date, maxTentativas: number, agora: Date): Promise<string[]>;
  /** Chaves prontas para tentar agora, das mais antigas para as mais novas. */
  pendentes(agora: Date, limite: number): Promise<string[]>;
  esgotadas(): Promise<EntradaDaCaixa[]>;
  /** Recuperação operacional: devolve uma entrada esgotada à fila, com as tentativas zeradas. */
  reabrir(chave: string, agora: Date): Promise<boolean>;
}

export type EstadoDaResposta = 'pendente' | 'enviando' | 'enviada' | 'esgotada';

export interface NovaResposta {
  /** Correlação com a mensagem que a originou (ex.: `<chave da entrada>:resposta`). */
  chave: string;
  fichaId: string;
  telefone: string;
  texto: string;
}

export interface RespostaDaCaixa extends NovaResposta {
  estado: EstadoDaResposta;
  tentativas: number;
  proximaTentativaEm: Date | null;
  erro?: string;
  criadaEm: Date;
  atualizadaEm: Date;
}

/**
 * Porta de saída: intenção de resposta ao agricultor, gravada antes do envio (#47). Separa "o
 * atendimento mudou a ficha" de "a resposta chegou": uma resposta que falhou é reenviada sem refazer a
 * regra de negócio.
 * Garante:
 * - `agendar` é idempotente por `chave` (`'repetida'` não cria outra intenção);
 * - `reivindicar` é atômico e só entrega resposta `pendente` já vencida;
 * - `confirmar` apaga o texto (já está na linha do tempo da ficha);
 * - a entrega é **pelo menos uma vez**: se o provedor aceitou mas a confirmação se perdeu (timeout,
 *   reinício), a resposta volta a `pendente` e pode chegar duas vezes. Entrega exatamente uma vez não é
 *   prometida (ADR 0013).
 */
export interface CaixaDeSaida {
  agendar(resposta: NovaResposta, agora: Date): Promise<'nova' | 'repetida'>;
  buscar(chave: string): Promise<RespostaDaCaixa | undefined>;
  reivindicar(chave: string, agora: Date): Promise<RespostaDaCaixa | undefined>;
  confirmar(chave: string, agora: Date): Promise<void>;
  falhar(chave: string, erro: string, proximaTentativaEm: Date | null, agora: Date): Promise<void>;
  recuperarInterrompidas(limite: Date, maxTentativas: number, agora: Date): Promise<string[]>;
  pendentes(agora: Date, limite: number): Promise<string[]>;
  esgotadas(): Promise<RespostaDaCaixa[]>;
  reabrir(chave: string, agora: Date): Promise<boolean>;
}

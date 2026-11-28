import Anthropic from '@anthropic-ai/sdk';
import type { ClienteDeMensagens } from './extrator-com-claude';

/** Liga o SDK oficial ao que o extrator usa. Tempo e tentativas curtos: o atendimento não espera o provedor. */
export function criarClienteAnthropic(apiKey: string): ClienteDeMensagens {
  const cliente = new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 });
  return { criar: (params) => cliente.messages.create(params) };
}

import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  AtenderMensagemWhatsApp,
  MensagemRecebida,
  ResultadoDoAtendimento,
} from '@produdoc/aplicacao';
import { WebhookWhatsAppSchema, type WebhookWhatsAppDto } from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import type { NumeroPermitido } from '../../../numeros-permitidos';
import { resumoDoErro, semDadosPessoais } from '../../../privacidade';

export interface MensagemDoWebhook {
  /** `key.id` da Evolution: identifica a entrega para não atender duas vezes. */
  id: string;
  mensagem: MensagemRecebida;
}

const SUFIXO_DE_PESSOA = '@s.whatsapp.net';

/**
 * Converte o payload da Evolution numa mensagem do nosso caso de uso. Descarta o que não é mensagem de
 * uma pessoa para nós (outros eventos, `fromMe`, grupos, status, LID sem telefone) e tipos não suportados.
 */
export function extrairMensagens(payload: WebhookWhatsAppDto): MensagemDoWebhook[] {
  const { key, message, pushName } = payload.data;
  if (payload.event !== 'messages.upsert' || !key || !message || key.fromMe) return [];
  // `remoteJidAlt` só vale quando o remetente veio como LID: em grupo e status ele não nos interessa.
  const jid = key.remoteJid.endsWith('@lid') ? key.remoteJidAlt : key.remoteJid;
  if (!jid?.endsWith(SUFIXO_DE_PESSOA)) return [];

  const base = {
    // O identificador pode trazer o aparelho depois de ":".
    telefone: jid.slice(0, -SUFIXO_DE_PESSOA.length).split(':')[0]!,
    ...(pushName ? { nomePerfil: pushName } : {}),
  };
  const texto = message.conversation ?? message.extendedTextMessage?.text;
  if (texto !== undefined) return [{ id: key.id, mensagem: { ...base, tipo: 'texto', texto } }];
  if (message.audioMessage) {
    // Sem a duração, o áudio é tratado como longo antes do aceite.
    const duracaoSegundos = message.audioMessage.seconds ?? Number.MAX_SAFE_INTEGER;
    const audio = { ...base, tipo: 'audio' as const, referenciaDoAudio: key.id, duracaoSegundos };
    return [{ id: key.id, mensagem: audio }];
  }
  if (message.imageMessage || message.documentMessage) {
    return [{ id: key.id, mensagem: { ...base, tipo: 'arquivo', referencia: key.id } }];
  }
  return [];
}

function lerWebhook(
  corpo: unknown,
): { valido: false; problemas: string[] } | { valido: true; mensagens: MensagemDoWebhook[] } {
  const payload = WebhookWhatsAppSchema.safeParse(corpo);
  if (!payload.success) {
    return {
      valido: false,
      problemas: payload.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  return { valido: true, mensagens: extrairMensagens(payload.data) };
}

export type ResultadoDaMensagem =
  | { ok: true; mensagem: MensagemRecebida; resultado: ResultadoDoAtendimento }
  | { ok: false; mensagem: MensagemRecebida; erro: Error };

async function atenderUma(
  { id, mensagem }: MensagemDoWebhook,
  atender: AtenderMensagemWhatsApp,
): Promise<ResultadoDaMensagem> {
  try {
    // O `key.id` segue para o caso de uso, que o guarda na ficha e ignora a entrega repetida (#21).
    return { ok: true, mensagem, resultado: await atender.executar({ ...mensagem, id }) };
  } catch (erro) {
    return { ok: false, mensagem, erro: erro instanceof Error ? erro : new Error(String(erro)) };
  }
}

/**
 * Processamento de um corpo de webhook: valida pelo contrato, extrai as mensagens e atende uma a uma.
 * A falha de uma mensagem não impede as seguintes. Usado pelo painel de debug (#32); o webhook real usa as
 * mesmas leitura e execução, em segundo plano.
 */
export async function processarWebhook(
  corpo: unknown,
  atender: AtenderMensagemWhatsApp,
): Promise<
  { valido: false; problemas: string[] } | { valido: true; resultados: ResultadoDaMensagem[] }
> {
  const lido = lerWebhook(corpo);
  if (!lido.valido) return lido;
  const resultados: ResultadoDaMensagem[] = [];
  for (const recebida of lido.mensagens) {
    resultados.push(await atenderUma(recebida, atender));
  }
  return { valido: true, resultados };
}

/** O que vai para o log: nunca o conteúdo da mensagem (pode ter CPF e dado de família). */
export function resumoParaLog(resultado: ResultadoDoAtendimento) {
  const { acao } = resultado;
  return 'fichaId' in resultado ? { acao, fichaId: resultado.fichaId } : { acao };
}

/** Compara em tempo constante; sem segredo configurado, ninguém entra. */
function segredoConfere(recebido: unknown, esperado: string): boolean {
  if (!esperado || typeof recebido !== 'string') return false;
  const resumo = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(resumo(recebido), resumo(esperado));
}

const IDS_LEMBRADOS = 5_000;

/**
 * Adaptador de entrada da frente do agricultor (webhook da Evolution API).
 * Responde 200 antes de atender, para a Evolution não reenviar; atende na ordem de chegada e ignora
 * `key.id` repetido. Fila e ids ficam em memória (ADR 0009).
 */
export function rotasDoWhatsApp(
  app: FastifyInstance,
  deps: { atender: AtenderMensagemWhatsApp; segredo: string; permitido: NumeroPermitido },
) {
  const vistos = new Set<string>();
  let fila: Promise<void> = Promise.resolve();

  const inedito = (id: string) => {
    if (vistos.has(id)) return false;
    vistos.add(id);
    // O Set guarda a ordem de inserção: o primeiro é o mais antigo.
    if (vistos.size > IDS_LEMBRADOS) vistos.delete(vistos.values().next().value!);
    return true;
  };

  app.post(
    '/webhooks/whatsapp',
    {
      // Antes de ler o corpo: quem não tem o segredo não chega a ser processado.
      onRequest: async (req, resposta) => {
        if (!segredoConfere(req.headers['x-webhook-secret'], deps.segredo)) {
          return resposta.status(401).send();
        }
      },
    },
    async (req, resposta) => {
      const lido = lerWebhook(req.body);
      if (!lido.valido) {
        req.log.warn({ problemas: lido.problemas }, 'webhook do WhatsApp fora do contrato');
        return resposta.status(200).send();
      }
      for (const recebida of lido.mensagens) {
        // Fora da lista (#66): nada é guardado nem respondido.
        if (!deps.permitido(recebida.mensagem.telefone)) {
          req.log.info('mensagem de número fora da lista descartada');
          continue;
        }
        if (!inedito(recebida.id)) continue;
        fila = fila.then(async () => {
          // Logs sem dado pessoal: nada da fala do produtor nem `detail` do pg (traz o telefone).
          const r = await atenderUma(recebida, deps.atender);
          if (!r.ok) {
            req.log.warn(
              { erro: resumoDoErro(r.erro) },
              'mensagem do WhatsApp perdida (sem nova tentativa)',
            );
          } else if (r.resultado.acao === 'recebida-sem-resposta') {
            // Mensagem salva na ficha; só a resposta do bot não saiu.
            req.log.warn(
              { ...resumoParaLog(r.resultado), motivo: semDadosPessoais(r.resultado.motivo) },
              'resposta do bot ao WhatsApp falhou',
            );
          } else {
            req.log.info(resumoParaLog(r.resultado), 'mensagem do WhatsApp atendida');
          }
        });
      }
      return resposta.status(200).send();
    },
  );

  return {
    /** Resolve quando tudo o que já foi aceito terminou de ser atendido. */
    ocioso: () => fila,
  };
}

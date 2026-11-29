import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  AtenderMensagemWhatsApp,
  MensagemRecebida,
  ProcessarEntrada,
  ResultadoDaEntrada,
  ResultadoDoAtendimento,
} from '@produdoc/aplicacao';
import { WebhookWhatsAppSchema, type WebhookWhatsAppDto } from '@produdoc/contratos';
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import type { NumeroPermitido } from '../../../numeros-permitidos';
import { resumoDoErro, semDadosPessoais } from '../../../privacidade';

export interface MensagemDoWebhook {
  /** `key.id` da Evolution: identifica a entrega para não atender duas vezes. */
  id: string;
  /** Instância + `key.id`: a chave de idempotência da caixa de entrada (#47). */
  chave: string;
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
  const chave = `${payload.instance}:${key.id}`;
  const texto = message.conversation ?? message.extendedTextMessage?.text;
  if (texto !== undefined) {
    return [{ id: key.id, chave, mensagem: { ...base, tipo: 'texto', texto } }];
  }
  if (message.audioMessage) {
    // Sem a duração, o áudio é tratado como longo antes do aceite.
    const duracaoSegundos = message.audioMessage.seconds ?? Number.MAX_SAFE_INTEGER;
    const audio = { ...base, tipo: 'audio' as const, referenciaDoAudio: key.id, duracaoSegundos };
    return [{ id: key.id, chave, mensagem: audio }];
  }
  if (message.imageMessage || message.documentMessage) {
    return [{ id: key.id, chave, mensagem: { ...base, tipo: 'arquivo', referencia: key.id } }];
  }
  if (message.locationMessage) {
    const { degreesLatitude: latitude, degreesLongitude: longitude } = message.locationMessage;
    return [{ id: key.id, chave, mensagem: { ...base, tipo: 'localizacao', latitude, longitude } }];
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

/** O que vai para o log de uma entrada processada: nunca o conteúdo nem o telefone. */
function registrarResultado(log: FastifyBaseLogger, r: ResultadoDaEntrada) {
  if (r.estado === 'concluida') {
    if (r.resultado.acao === 'recebida-sem-resposta') {
      // Mensagem salva na ficha; a resposta fica na caixa de saída e é reenviada.
      log.warn(
        { ...resumoParaLog(r.resultado), motivo: semDadosPessoais(r.resultado.motivo) },
        'resposta do bot ao WhatsApp falhou; será reenviada',
      );
    } else {
      log.info(resumoParaLog(r.resultado), 'mensagem do WhatsApp atendida');
    }
  } else if (r.estado === 'falhou') {
    log.warn(
      { erro: r.erro },
      'atendimento da mensagem do WhatsApp falhou; nova tentativa agendada',
    );
  } else if (r.estado === 'esgotada') {
    log.error(
      { erro: r.erro },
      'mensagem do WhatsApp esgotou as tentativas; fica na caixa de entrada',
    );
  }
}

/**
 * Adaptador de entrada da frente do agricultor (webhook da Evolution API).
 * Grava a mensagem na caixa de entrada (idempotente por instância + `key.id`) **antes** de responder
 * 200; se não conseguir gravar, responde 500 e a Evolution reenvia (ADR 0013). O atendimento roda em
 * seguida, em ordem para cada telefone e em paralelo entre telefones (#117); falha dele vira nova
 * tentativa do worker, não perda.
 */
export function rotasDoWhatsApp(
  app: FastifyInstance,
  deps: { processar: ProcessarEntrada; segredo: string; permitido: NumeroPermitido },
) {
  const emCurso = new Set<Promise<void>>();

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
      const gravadas: MensagemDoWebhook[] = [];
      for (const recebida of lido.mensagens) {
        // Fora da lista (#66): nada é guardado nem respondido.
        if (!deps.permitido(recebida.mensagem.telefone)) {
          req.log.info('mensagem de número fora da lista descartada');
          continue;
        }
        try {
          await deps.processar.receber(recebida.chave, { ...recebida.mensagem, id: recebida.id });
        } catch (erro) {
          // Sem gravar, nada garante que a mensagem não se perca: 500 faz a Evolution reenviar.
          req.log.error(
            { erro: resumoDoErro(erro) },
            'não foi possível gravar a mensagem do WhatsApp',
          );
          return resposta.status(500).send();
        }
        gravadas.push(recebida);
      }
      for (const { chave, mensagem } of gravadas) {
        // Logs sem dado pessoal: nada da fala do produtor nem `detail` do pg (traz o telefone).
        const atendimento: Promise<void> = deps.processar
          .processar(chave, mensagem.telefone)
          .then((r) => registrarResultado(req.log, r))
          .catch((erro: unknown) => {
            req.log.error(
              { erro: resumoDoErro(erro) },
              'caixa de entrada indisponível; o worker tenta de novo',
            );
          })
          .finally(() => emCurso.delete(atendimento));
        emCurso.add(atendimento);
      }
      return resposta.status(200).send();
    },
  );

  return {
    /** Resolve quando tudo o que já foi aceito terminou de ser atendido. */
    ocioso: async () => {
      while (emCurso.size) await Promise.all(emCurso);
    },
  };
}

export { registrarResultado };

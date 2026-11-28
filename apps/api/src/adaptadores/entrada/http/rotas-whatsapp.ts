import type {
  AtenderMensagemWhatsApp,
  MensagemRecebida,
  ResultadoDoAtendimento,
} from '@produdoc/aplicacao';
import { WebhookWhatsAppSchema, type WebhookWhatsAppDto } from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';
import { resumoDoErro, semDadosPessoais } from '../../../privacidade';

/** Converte o payload da Meta em mensagens do nosso caso de uso. Tipos não suportados são descartados. */
export function extrairMensagens(payload: WebhookWhatsAppDto): MensagemRecebida[] {
  const mensagens: MensagemRecebida[] = [];
  for (const entrada of payload.entry) {
    for (const mudanca of entrada.changes) {
      const nomes = new Map(
        (mudanca.value.contacts ?? []).map((c) => [c.wa_id, c.profile?.name] as const),
      );
      for (const m of mudanca.value.messages ?? []) {
        const nome = nomes.get(m.from);
        const base = { id: m.id, telefone: m.from, ...(nome ? { nomePerfil: nome } : {}) };
        if (m.type === 'text' && m.text)
          mensagens.push({ ...base, tipo: 'texto', texto: m.text.body });
        if (m.type === 'audio' && m.audio) {
          mensagens.push({ ...base, tipo: 'audio', referenciaDoAudio: m.audio.id });
        }
      }
    }
  }
  return mensagens;
}

export type ResultadoDaMensagem =
  | { ok: true; mensagem: MensagemRecebida; resultado: ResultadoDoAtendimento }
  | { ok: false; mensagem: MensagemRecebida; erro: Error };

/**
 * Processamento ÚNICO de um corpo de webhook: valida pelo contrato, extrai as mensagens e atende uma a uma.
 * A falha de uma mensagem não impede as seguintes. Usado pelo webhook real e pelo painel de debug (#32).
 */
export async function processarWebhook(
  corpo: unknown,
  atender: AtenderMensagemWhatsApp,
): Promise<
  { valido: false; problemas: string[] } | { valido: true; resultados: ResultadoDaMensagem[] }
> {
  const payload = WebhookWhatsAppSchema.safeParse(corpo);
  if (!payload.success) {
    return {
      valido: false,
      problemas: payload.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  const resultados: ResultadoDaMensagem[] = [];
  for (const mensagem of extrairMensagens(payload.data)) {
    try {
      resultados.push({ ok: true, mensagem, resultado: await atender.executar(mensagem) });
    } catch (erro) {
      resultados.push({
        ok: false,
        mensagem,
        erro: erro instanceof Error ? erro : new Error(String(erro)),
      });
    }
  }
  return { valido: true, resultados };
}

/** O que vai para o log: nunca o conteúdo da mensagem (pode ter CPF e dado de família). */
export function resumoParaLog(resultado: ResultadoDoAtendimento) {
  const { acao } = resultado;
  return 'fichaId' in resultado ? { acao, fichaId: resultado.fichaId } : { acao };
}

/** Adaptador de entrada da frente do agricultor (WhatsApp Cloud API). */
export function rotasDoWhatsApp(
  app: FastifyInstance,
  deps: { atender: AtenderMensagemWhatsApp; tokenDeVerificacao: string },
) {
  app.get('/webhooks/whatsapp', async (req, resposta) => {
    const q = req.query as Record<string, string | undefined>;
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === deps.tokenDeVerificacao) {
      return resposta.type('text/plain').send(q['hub.challenge'] ?? '');
    }
    return resposta.status(403).send();
  });

  app.post('/webhooks/whatsapp', async (req, resposta) => {
    // Sempre 200: a Meta reenviaria o lote inteiro em caso de erro e duplicaria o atendimento.
    const processado = await processarWebhook(req.body, deps.atender);
    if (!processado.valido) {
      req.log.warn({ problemas: processado.problemas }, 'webhook do WhatsApp fora do contrato');
      return resposta.status(200).send();
    }
    // Logs sem dado pessoal: nada de fala do produtor (`resultado.texto`) nem `detail` do pg (traz o telefone).
    let falhas = 0;
    for (const r of processado.resultados) {
      if (r.ok) {
        const resumo = resumoParaLog(r.resultado);
        if (r.resultado.acao === 'recebida-sem-resposta') {
          // Mensagem salva, resposta do bot não saiu: não conta como mensagem perdida.
          req.log.warn(
            { ...resumo, motivo: semDadosPessoais(r.resultado.motivo) },
            'resposta do bot ao WhatsApp falhou',
          );
        } else {
          req.log.info(resumo, 'mensagem do WhatsApp atendida');
        }
      } else {
        falhas += 1;
        req.log.error({ erro: resumoDoErro(r.erro) }, 'falha ao atender mensagem do WhatsApp');
      }
    }
    if (falhas > 0)
      req.log.warn(
        { falhas, total: processado.resultados.length },
        'mensagens do WhatsApp perdidas neste lote (sem nova tentativa)',
      );
    return resposta.status(200).send();
  });
}

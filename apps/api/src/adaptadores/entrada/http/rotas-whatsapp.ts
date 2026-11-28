import type { AtenderMensagemWhatsApp, MensagemRecebida } from '@produdoc/aplicacao';
import { WebhookWhatsAppSchema, type WebhookWhatsAppDto } from '@produdoc/contratos';
import type { FastifyInstance } from 'fastify';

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
        const base = { telefone: m.from, ...(nome ? { nomePerfil: nome } : {}) };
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
    const payload = WebhookWhatsAppSchema.safeParse(req.body);
    if (!payload.success) {
      req.log.warn({ issues: payload.error.issues }, 'webhook do WhatsApp fora do contrato');
      return resposta.status(200).send();
    }
    for (const mensagem of extrairMensagens(payload.data)) {
      const resultado = await deps.atender.executar(mensagem);
      req.log.info({ resultado }, 'mensagem do WhatsApp atendida');
    }
    return resposta.status(200).send();
  });
}

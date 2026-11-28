import { z } from './zod';

/**
 * Subconjunto do payload de webhook da WhatsApp Cloud API (Meta) que o MVP consome.
 * Campos não listados são aceitos e ignorados (passthrough), porque a Meta adiciona campos sem aviso.
 */
const MensagemSchema = z.looseObject({
  from: z.string(),
  id: z.string(),
  timestamp: z.string(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  audio: z.object({ id: z.string() }).optional(),
});

export const WebhookWhatsAppSchema = z
  .looseObject({
    object: z.literal('whatsapp_business_account'),
    entry: z.array(
      z.looseObject({
        changes: z.array(
          z.looseObject({
            value: z.looseObject({
              contacts: z
                .array(
                  z.looseObject({
                    wa_id: z.string(),
                    profile: z.object({ name: z.string() }).optional(),
                  }),
                )
                .optional(),
              messages: z.array(MensagemSchema).optional(),
            }),
          }),
        ),
      }),
    ),
  })
  .openapi('WebhookWhatsApp');

export type WebhookWhatsAppDto = z.infer<typeof WebhookWhatsAppSchema>;

import { z } from './zod';

/**
 * Subconjunto do webhook da Evolution API v2.3.8 que o MVP consome (docs/integracoes/whatsapp.md).
 * Campos não listados são aceitos e ignorados. O corpo pode trazer a chave da instância em `apikey`:
 * nunca registrar o corpo inteiro no log.
 */
export const WebhookWhatsAppSchema = z
  .looseObject({
    event: z.string(),
    instance: z.string(),
    data: z.looseObject({
      key: z
        .looseObject({
          remoteJid: z.string(),
          remoteJidAlt: z.string().optional(),
          fromMe: z.boolean(),
          id: z.string(),
        })
        .optional(),
      pushName: z.string().nullish(),
      message: z
        .looseObject({
          conversation: z.string().optional(),
          extendedTextMessage: z.looseObject({ text: z.string() }).optional(),
          audioMessage: z.looseObject({ seconds: z.number().optional() }).optional(),
          imageMessage: z.looseObject({}).optional(),
          documentMessage: z.looseObject({}).optional(),
        })
        .nullish(),
    }),
  })
  .openapi('WebhookWhatsApp');

export type WebhookWhatsAppDto = z.infer<typeof WebhookWhatsAppSchema>;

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
          locationMessage: z
            .looseObject({ degreesLatitude: z.number(), degreesLongitude: z.number() })
            .optional()
            .openapi({
              description:
                'Localização mandada pelo agricultor (#27). A coordenada fica só na ficha; nunca registrar no log.',
            }),
        })
        .nullish(),
    }),
  })
  .openapi('WebhookWhatsApp');

export type WebhookWhatsAppDto = z.infer<typeof WebhookWhatsAppSchema>;

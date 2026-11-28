import { z } from './zod';

/** Contrato do acompanhamento do cadastro (etapas, atribuição e linha do tempo). */
export const EtapaSchema = z
  .enum([
    'em-coleta',
    'em-validacao',
    'novo-lead',
    'aguardando-agricultor',
    'em-conferencia',
    'pronto-para-proposta',
    'encerrado',
  ])
  .openapi('Etapa');

const base = { em: z.iso.datetime(), autor: z.string() };

export const EventoDaFichaSchema = z
  .discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('exclusao-de-dados-pedida'), ...base }),
    z.object({ tipo: z.literal('ficha-criada'), ...base, origem: z.enum(['whatsapp', 'painel']) }),
    z.object({
      tipo: z.literal('etapa-alterada'),
      ...base,
      de: EtapaSchema,
      para: EtapaSchema,
      observacao: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('ficha-atribuida'),
      ...base,
      instituicaoId: z.string(),
      intermediarioId: z.string().optional(),
      observacao: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('boas-vindas-enviada'),
      ...base,
      telefone: z.string(),
      consentimentoConfirmadoPor: z.string(),
    }),
  ])
  .openapi('EventoDaFicha');

/** O autor é sempre o usuário da sessão (não vem no corpo). */
export const MudarEtapaEntradaSchema = z
  .object({
    etapa: EtapaSchema,
    observacao: z.string().optional(),
  })
  .openapi('MudarEtapaEntrada');

export const AtribuirFichaEntradaSchema = z
  .object({
    intermediarioId: z.string().min(1).optional().openapi({
      description:
        'Sem valor: quem está logado assume a ficha. Para um colega, só o administrador da instituição.',
    }),
    observacao: z.string().optional(),
  })
  .openapi('AtribuirFichaEntrada', {
    description: 'A ficha vai sempre para a instituição de quem está logado.',
  });

export type EtapaDto = z.infer<typeof EtapaSchema>;
export type EventoDaFichaDto = z.infer<typeof EventoDaFichaSchema>;
export type MudarEtapaEntradaDto = z.infer<typeof MudarEtapaEntradaSchema>;
export type AtribuirFichaEntradaDto = z.infer<typeof AtribuirFichaEntradaSchema>;

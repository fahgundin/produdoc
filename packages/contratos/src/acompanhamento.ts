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
  ])
  .openapi('EventoDaFicha');

/**
 * `autor` vem no corpo enquanto não há login (#16, pós-MVP). Com autenticação, passa a ser
 * o usuário da sessão e este campo será ignorado.
 */
export const MudarEtapaEntradaSchema = z
  .object({
    etapa: EtapaSchema,
    autor: z.string().min(1),
    observacao: z.string().optional(),
  })
  .openapi('MudarEtapaEntrada');

export const AtribuirFichaEntradaSchema = z
  .object({
    instituicaoId: z.string().min(1),
    intermediarioId: z.string().min(1).optional(),
    autor: z.string().min(1),
    observacao: z.string().optional(),
  })
  .openapi('AtribuirFichaEntrada');

export type EtapaDto = z.infer<typeof EtapaSchema>;
export type EventoDaFichaDto = z.infer<typeof EventoDaFichaSchema>;
export type MudarEtapaEntradaDto = z.infer<typeof MudarEtapaEntradaSchema>;
export type AtribuirFichaEntradaDto = z.infer<typeof AtribuirFichaEntradaSchema>;

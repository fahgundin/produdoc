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
export type MudarEtapaEntradaDto = z.infer<typeof MudarEtapaEntradaSchema>;
export type AtribuirFichaEntradaDto = z.infer<typeof AtribuirFichaEntradaSchema>;

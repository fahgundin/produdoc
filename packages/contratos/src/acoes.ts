import { z } from './zod';

/**
 * Contrato das ações de regularização de uma pendência (#57). Os enums e limites duplicam os do
 * domínio de propósito; um teste na API garante a sincronia.
 */
export const EstadoDaAcaoSchema = z
  .enum(['a-iniciar', 'em-andamento', 'aguardando-orgao', 'concluida'])
  .openapi('EstadoDaAcao');

export const DependenciaDaAcaoSchema = z
  .enum(['instituicao', 'familia', 'orgao', 'terceiro'])
  .openapi('DependenciaDaAcao', {
    description:
      'De quem depende a próxima providência. `instituicao`: de quem atende (o responsável pela ação). Enquanto a ação está `aguardando-orgao`, é sempre `orgao`.',
  });

export const CampoAlteravelDaAcaoSchema = z
  .enum([
    'descricao',
    'responsavelId',
    'proximoPasso',
    'dependeDe',
    'acompanharEm',
    'orgao',
    'protocolo',
    'dataDoProtocolo',
  ])
  .openapi('CampoAlteravelDaAcao');

export const TAMANHOS_MAXIMOS_DA_ACAO = {
  descricao: 500,
  proximoPasso: 500,
  justificativa: 1000,
  orgao: 200,
  protocolo: 100,
} as const;

const SEM_CPF = 'CPF digitado no texto é mascarado antes de gravar';

export const AcaoDeRegularizacaoSchema = z
  .object({
    id: z.string(),
    itemId: z.string().openapi({ description: 'Item do checklist da ficha (a pendência)' }),
    descricao: z.string(),
    responsavelId: z.string().openapi({ description: 'Id do intermediário responsável' }),
    proximoPasso: z.string(),
    dependeDe: DependenciaDaAcaoSchema,
    estado: EstadoDaAcaoSchema,
    acompanharEm: z.iso.date().nullable().openapi({ description: 'Data de acompanhamento' }),
    orgao: z.string().nullable(),
    protocolo: z.string().nullable(),
    dataDoProtocolo: z.iso.date().nullable(),
    conclusao: z
      .object({ justificativa: z.string(), por: z.string(), em: z.iso.datetime() })
      .nullable()
      .openapi({
        description:
          'Só enquanto a ação está concluída; conclusões anteriores ficam na linha do tempo. Não diz que o documento foi conferido nem que há regularidade ambiental.',
      }),
    criadaEm: z.iso.datetime(),
    atualizadaEm: z.iso.datetime(),
  })
  .openapi('AcaoDeRegularizacao');

const texto = (maximo: number) => z.string().max(maximo).openapi({ description: SEM_CPF });

export const CriarAcaoEntradaSchema = z
  .object({
    itemId: z.string().min(1).openapi({
      description: 'Item do checklist não dispensado e ainda não conferido',
    }),
    descricao: texto(TAMANHOS_MAXIMOS_DA_ACAO.descricao),
    proximoPasso: texto(TAMANHOS_MAXIMOS_DA_ACAO.proximoPasso),
    responsavelId: z.string().min(1).optional().openapi({
      description:
        'Sem valor: quem está logado. Para um colega, só o administrador da instituição.',
    }),
    dependeDe: DependenciaDaAcaoSchema.optional(),
    acompanharEm: z.iso.date().optional(),
    orgao: texto(TAMANHOS_MAXIMOS_DA_ACAO.orgao).optional(),
    protocolo: texto(TAMANHOS_MAXIMOS_DA_ACAO.protocolo).optional(),
    dataDoProtocolo: z.iso.date().optional(),
  })
  .openapi('CriarAcaoEntrada', {
    description: 'A ação nasce `a-iniciar`. O autor é o usuário da sessão.',
  });

export const AlterarAcaoEntradaSchema = z
  .object({
    descricao: texto(TAMANHOS_MAXIMOS_DA_ACAO.descricao).optional(),
    proximoPasso: texto(TAMANHOS_MAXIMOS_DA_ACAO.proximoPasso).optional(),
    responsavelId: z.string().min(1).optional(),
    dependeDe: DependenciaDaAcaoSchema.optional(),
    acompanharEm: z.iso.date().nullable().optional(),
    orgao: texto(TAMANHOS_MAXIMOS_DA_ACAO.orgao).nullable().optional(),
    protocolo: texto(TAMANHOS_MAXIMOS_DA_ACAO.protocolo).nullable().optional(),
    dataDoProtocolo: z.iso.date().nullable().optional(),
  })
  .openapi('AlterarAcaoEntrada', {
    description: 'Só o que for enviado muda; `null` apaga um campo opcional.',
  });

export const MudarEstadoDaAcaoEntradaSchema = z
  .object({
    estado: EstadoDaAcaoSchema,
    justificativa: texto(TAMANHOS_MAXIMOS_DA_ACAO.justificativa)
      .optional()
      .openapi({
        description: `Justificativa ou evidência. Obrigatória para concluir; opcional nas demais mudanças, inclusive na reabertura. ${SEM_CPF}.`,
      }),
  })
  .openapi('MudarEstadoDaAcaoEntrada');

export const AndamentoDasAcoesSchema = z
  .object({
    abertas: z.number().int().min(0),
    concluidas: z.number().int().min(0),
    acoes: z
      .array(
        z.object({
          id: z.string(),
          itemId: z.string(),
          estado: EstadoDaAcaoSchema,
          dependeDe: DependenciaDaAcaoSchema,
          acompanharEm: z.iso.date().nullable(),
          atualizadaEm: z.iso.datetime(),
        }),
      )
      .openapi({ description: 'Só as ações abertas, na ordem de criação' }),
  })
  .openapi('AndamentoDasAcoes', {
    description:
      'Resumo para consulta (inclusive futura, pelo bot): sem texto livre, órgão, protocolo nem identificação de pessoas.',
  });

export type EstadoDaAcaoDto = z.infer<typeof EstadoDaAcaoSchema>;
export type DependenciaDaAcaoDto = z.infer<typeof DependenciaDaAcaoSchema>;
export type CampoAlteravelDaAcaoDto = z.infer<typeof CampoAlteravelDaAcaoSchema>;
export type AcaoDeRegularizacaoDto = z.infer<typeof AcaoDeRegularizacaoSchema>;
export type CriarAcaoEntradaDto = z.infer<typeof CriarAcaoEntradaSchema>;
export type AlterarAcaoEntradaDto = z.infer<typeof AlterarAcaoEntradaSchema>;
export type MudarEstadoDaAcaoEntradaDto = z.infer<typeof MudarEstadoDaAcaoEntradaSchema>;
export type AndamentoDasAcoesDto = z.infer<typeof AndamentoDasAcoesSchema>;

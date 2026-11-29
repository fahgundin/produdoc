import { z } from './zod';

/**
 * Contrato dos impedimentos além da documentação (#76). É um registro do que alguém informou, não
 * uma decisão de crédito: não há tipo "sem garantia" nem estado "aceito". Os enums e limites duplicam
 * os do domínio de propósito; um teste na API garante a sincronia.
 */
export const TipoDeImpedimentoSchema = z
  .enum([
    'documental',
    'garantia-nao-informada',
    'garantia-a-avaliar',
    'garantia-insuficiente-ou-recusada',
    'valor-disponivel-insuficiente',
    'aguardando-analise',
    'outro',
  ])
  .openapi('TipoDeImpedimento', {
    description:
      'Ausência de informação sobre garantia é `garantia-nao-informada` ou `garantia-a-avaliar`, nunca "sem garantia". `garantia-insuficiente-ou-recusada` só vale como retorno da instituição; `valor-disponivel-insuficiente` registra a informação de que o valor é insuficiente (a origem diz de quem veio), sem cálculo nem recomendação.',
  });

export const OrigemDoImpedimentoSchema = z
  .enum(['relato-do-produtor', 'consultor', 'retorno-da-instituicao'])
  .openapi('OrigemDoImpedimento', { description: 'De quem veio a informação' });

export const EstadoDoImpedimentoSchema = z
  .enum(['a-avaliar', 'ativo', 'resolvido', 'descartado'])
  .openapi('EstadoDoImpedimento');

export const CampoAlteravelDoImpedimentoSchema = z
  .enum(['responsavelId', 'proximoPasso'])
  .openapi('CampoAlteravelDoImpedimento');

export const TAMANHOS_MAXIMOS_DO_IMPEDIMENTO = { justificativa: 1000, proximoPasso: 500 } as const;

const SEM_CPF = 'CPF digitado no texto é mascarado antes de gravar';
const texto = (maximo: number) => z.string().max(maximo).openapi({ description: SEM_CPF });

export const ImpedimentoSchema = z
  .object({
    id: z.string(),
    tipo: TipoDeImpedimentoSchema,
    origem: OrigemDoImpedimentoSchema,
    estado: EstadoDoImpedimentoSchema,
    justificativa: z.string().nullable().openapi({
      description: 'O que foi informado ao registrar. Nunca é reescrita.',
    }),
    responsavelId: z.string().openapi({ description: 'Id do intermediário responsável' }),
    proximoPasso: z.string(),
    criadoPor: z.string(),
    criadoEm: z.iso.datetime(),
    atualizadoEm: z.iso.datetime(),
    fechamento: z
      .object({
        estado: z.enum(['resolvido', 'descartado']),
        origem: OrigemDoImpedimentoSchema,
        justificativa: z.string(),
        por: z.string(),
        em: z.iso.datetime(),
      })
      .nullable()
      .openapi({
        description:
          'Só enquanto resolvido ou descartado; fechamentos anteriores ficam na linha do tempo. Não altera o registro original nem o estado dos documentos.',
      }),
  })
  .openapi('Impedimento');

export const ResumoDeImpedimentosSchema = z
  .object({
    prontidaoDocumental: z.enum(['com-a-familia', 'aguardando-conferencia', 'concluido']).openapi({
      description:
        'De quem é a próxima ação sobre os documentos. Vem só do checklist; não é liberação de crédito.',
    }),
    atendimentoImpedido: z.boolean().openapi({
      description:
        'Há impedimento `ativo`. Vem só dos impedimentos e não muda a situação dos documentos.',
    }),
    abertos: z.number().int().min(0),
    fechados: z.number().int().min(0),
    impedimentos: z
      .array(
        z.object({
          id: z.string(),
          tipo: TipoDeImpedimentoSchema,
          estado: z.enum(['a-avaliar', 'ativo']),
          origem: OrigemDoImpedimentoSchema,
          atualizadoEm: z.iso.datetime(),
        }),
      )
      .openapi({ description: 'Só os abertos, na ordem em que foram registrados' }),
  })
  .openapi('ResumoDeImpedimentos', {
    description:
      'Resumo para consulta (inclusive futura, pelo bot): sem texto livre nem identificação de pessoas. Não diz que o crédito foi liberado, recusado ou recomendado: essa decisão é da instituição.',
  });

export const RegistrarImpedimentoEntradaSchema = z
  .object({
    tipo: TipoDeImpedimentoSchema,
    origem: OrigemDoImpedimentoSchema,
    estado: z.enum(['a-avaliar', 'ativo']).optional().openapi({
      description: 'Sem valor: `ativo` para retorno da instituição, `a-avaliar` nos demais.',
    }),
    justificativa: texto(TAMANHOS_MAXIMOS_DO_IMPEDIMENTO.justificativa)
      .optional()
      .openapi({ description: `Obrigatória no tipo \`outro\`. ${SEM_CPF}.` }),
    responsavelId: z.string().min(1).optional().openapi({
      description:
        'Sem valor: quem está logado. Para um colega, só o administrador da instituição.',
    }),
    proximoPasso: texto(TAMANHOS_MAXIMOS_DO_IMPEDIMENTO.proximoPasso),
  })
  .openapi('RegistrarImpedimentoEntrada', {
    description: 'O autor é o usuário da sessão.',
  });

export const AlterarImpedimentoEntradaSchema = z
  .object({
    responsavelId: z.string().min(1).optional(),
    proximoPasso: texto(TAMANHOS_MAXIMOS_DO_IMPEDIMENTO.proximoPasso).optional(),
  })
  .openapi('AlterarImpedimentoEntrada', {
    description: 'Só o que for enviado muda. A justificativa registrada nunca é alterada.',
  });

export const MudarEstadoDoImpedimentoEntradaSchema = z
  .object({
    estado: EstadoDoImpedimentoSchema,
    origem: OrigemDoImpedimentoSchema,
    justificativa: texto(TAMANHOS_MAXIMOS_DO_IMPEDIMENTO.justificativa)
      .optional()
      .openapi({
        description: `Retorno ou motivo. Obrigatória para resolver ou descartar. ${SEM_CPF}.`,
      }),
  })
  .openapi('MudarEstadoDoImpedimentoEntrada');

export type TipoDeImpedimentoDto = z.infer<typeof TipoDeImpedimentoSchema>;
export type OrigemDoImpedimentoDto = z.infer<typeof OrigemDoImpedimentoSchema>;
export type EstadoDoImpedimentoDto = z.infer<typeof EstadoDoImpedimentoSchema>;
export type CampoAlteravelDoImpedimentoDto = z.infer<typeof CampoAlteravelDoImpedimentoSchema>;
export type ImpedimentoDto = z.infer<typeof ImpedimentoSchema>;
export type ResumoDeImpedimentosDto = z.infer<typeof ResumoDeImpedimentosSchema>;
export type RegistrarImpedimentoEntradaDto = z.infer<typeof RegistrarImpedimentoEntradaSchema>;
export type AlterarImpedimentoEntradaDto = z.infer<typeof AlterarImpedimentoEntradaSchema>;
export type MudarEstadoDoImpedimentoEntradaDto = z.infer<
  typeof MudarEstadoDoImpedimentoEntradaSchema
>;

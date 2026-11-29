import { z } from './zod';

/**
 * Contrato das avaliações ambientais por imóvel (#85). Separadas da conferência documental: um
 * documento conferido não muda a avaliação, e a avaliação não confere documento nem autoriza
 * atividade. Não existe selo de "regularidade ambiental": cada verificação tem o próprio resultado.
 * Os enums e limites duplicam os do domínio de propósito; um teste na API garante a sincronia.
 */
export const EscopoDaVerificacaoAmbientalSchema = z
  .enum(['car-apresentado', 'embargo-ibama', 'outro'])
  .openapi('EscopoDaVerificacaoAmbiental', {
    description: 'O que foi verificado. `outro` exige `descricaoDoEscopo`.',
  });

export const OrigemDaVerificacaoAmbientalSchema = z
  .enum(['relato-do-produtor', 'consulta-automatizada', 'avaliacao-do-intermediario'])
  .openapi('OrigemDaVerificacaoAmbiental', {
    description:
      'De onde veio o resultado. Não substitui a conferência humana: quem registra é sempre o usuário da sessão, e o relato do produtor nunca conclui `sem-pendencia-identificada`.',
  });

export const ResultadoDaVerificacaoAmbientalSchema = z
  .enum(['nao-verificado', 'inconclusivo', 'pendencia-identificada', 'sem-pendencia-identificada'])
  .openapi('ResultadoDaVerificacaoAmbiental', {
    description:
      'Vale só para aquela verificação (escopo, fonte, data e alcance). `sem-pendencia-identificada` não é selo de regularidade ambiental e exige fonte disponível e ao menos uma evidência.',
  });

export const SituacaoDaFonteAmbientalSchema = z
  .enum(['disponivel', 'indisponivel', 'desatualizada'])
  .openapi('SituacaoDaFonteAmbiental', {
    description: 'Fonte indisponível ou desatualizada nunca produz `sem-pendencia-identificada`.',
  });

export const AlcanceDaVerificacaoAmbientalSchema = z
  .enum(['imovel', 'cpf-do-titular', 'nao-identificado'])
  .openapi('AlcanceDaVerificacaoAmbiental', {
    description:
      'Sobre o que a consulta respondeu. Consulta pelo CPF do titular não identifica o imóvel; fora de `imovel`, `limitacao` é obrigatória.',
  });

export const TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL = {
  descricaoDoImovel: 300,
  identificadorDoImovel: 100,
  descricaoDoEscopo: 200,
  fonte: 200,
  motivo: 1000,
  limitacao: 1000,
  proximaProvidencia: 500,
  referencia: 300,
} as const;
export const MAXIMO_DE_EVIDENCIAS = 20;

const T = TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL;
const SEM_CPF = 'CPF digitado no texto é mascarado antes de gravar';
const texto = (maximo: number) => z.string().max(maximo).openapi({ description: SEM_CPF });

export const ReferenciaDoImovelSchema = z
  .object({
    descricao: z.string().openapi({ description: `Como o imóvel é reconhecido. ${SEM_CPF}.` }),
    identificador: z.string().nullable().openapi({
      description: 'Identificador já disponível (código do CAR, matrícula), quando houver',
    }),
  })
  .openapi('ReferenciaDoImovel', {
    description:
      'Referência explícita ao imóvel avaliado. Uma ficha pode ter vários imóveis; o CPF do titular não identifica um imóvel.',
  });

export const EvidenciaAmbientalSchema = z
  .discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('documento-da-ficha'),
      itemId: z.string().openapi({
        description:
          'Item do checklist desta ficha. O arquivo continua sob as permissões da ficha; nenhum link é exposto.',
      }),
    }),
    z.object({
      tipo: z.literal('referencia-interna'),
      referencia: texto(T.referencia).openapi({
        description: 'Número de protocolo, recibo ou outra referência interna. Link é recusado.',
      }),
    }),
  ])
  .openapi('EvidenciaAmbiental');

export const RegistroDeVerificacaoAmbientalSchema = z
  .object({
    versao: z.number().int().min(1),
    escopo: EscopoDaVerificacaoAmbientalSchema,
    descricaoDoEscopo: z.string().nullable(),
    origem: OrigemDaVerificacaoAmbientalSchema,
    fonte: z.object({ nome: z.string(), situacao: SituacaoDaFonteAmbientalSchema }),
    consultadoEm: z.iso.datetime().openapi({ description: 'Quando a consulta foi feita' }),
    alcance: AlcanceDaVerificacaoAmbientalSchema,
    resultado: ResultadoDaVerificacaoAmbientalSchema,
    motivo: z.string().nullable(),
    limitacao: z.string().nullable(),
    evidencias: z.array(EvidenciaAmbientalSchema),
    acaoId: z
      .string()
      .nullable()
      .openapi({ description: 'Ação de regularização (#57) ligada à pendência' }),
    proximaProvidencia: z.string().nullable(),
    registradoPor: z.string(),
    registradoEm: z.iso.datetime(),
  })
  .openapi('RegistroDeVerificacaoAmbiental', {
    description: 'Uma versão do resultado. Nunca é alterada; nova consulta é nova versão.',
  });

export const AvaliacaoAmbientalSchema = z
  .object({
    id: z.string(),
    imovel: ReferenciaDoImovelSchema,
    registros: z.array(RegistroDeVerificacaoAmbientalSchema).openapi({
      description: 'Todas as versões de todas as verificações, na ordem em que foram registradas',
    }),
    criadoPor: z.string(),
    criadoEm: z.iso.datetime(),
    atualizadoEm: z.iso.datetime(),
  })
  .openapi('AvaliacaoAmbiental');

export const AvaliacoesAmbientaisSchema = z
  .object({ avaliacoes: z.array(AvaliacaoAmbientalSchema) })
  .openapi('AvaliacoesAmbientais');

export const ResumoDaVerificacaoAmbientalSchema = z
  .object({
    escopo: EscopoDaVerificacaoAmbientalSchema,
    descricaoDoEscopo: z.string().nullable(),
    versoes: z.number().int().min(1),
    atual: z.object({
      versao: z.number().int().min(1),
      resultado: ResultadoDaVerificacaoAmbientalSchema,
      origem: OrigemDaVerificacaoAmbientalSchema,
      fonte: z.object({ nome: z.string(), situacao: SituacaoDaFonteAmbientalSchema }),
      consultadoEm: z.iso.datetime(),
      alcance: AlcanceDaVerificacaoAmbientalSchema,
      motivo: z.string().nullable(),
      limitacao: z.string().nullable(),
      proximaProvidencia: z.string().nullable(),
      acaoId: z.string().nullable(),
      evidencias: z.number().int().min(0).openapi({ description: 'Quantas evidências' }),
    }),
    precisaNovaVerificacao: z.boolean().openapi({
      description: 'Sem conclusão, ou fonte que não estava disponível e atualizada',
    }),
    ultimaConclusiva: z
      .object({
        versao: z.number().int().min(1),
        resultado: ResultadoDaVerificacaoAmbientalSchema,
        consultadoEm: z.iso.datetime(),
        alcance: AlcanceDaVerificacaoAmbientalSchema,
      })
      .nullable()
      .openapi({
        description:
          'Última conclusão anterior, quando a atual pede nova verificação. Só histórico: não vale como resultado atual.',
      }),
  })
  .openapi('ResumoDaVerificacaoAmbiental');

export const ResumoDasAvaliacoesAmbientaisSchema = z
  .object({
    avaliacoes: z.array(
      z.object({
        id: z.string(),
        imovel: ReferenciaDoImovelSchema,
        atualizadoEm: z.iso.datetime(),
        verificacoes: z.array(ResumoDaVerificacaoAmbientalSchema),
      }),
    ),
  })
  .openapi('ResumoDasAvaliacoesAmbientais', {
    description:
      'Por imóvel e por verificação: o que foi verificado, quando, resultado, limitações e próxima providência. Não há campo agregado de regularidade ambiental, sem identificação de pessoas nem evidências.',
  });

export const RegistrarAvaliacaoAmbientalEntradaSchema = z
  .object({
    imovel: z.object({
      descricao: texto(T.descricaoDoImovel),
      identificador: texto(T.identificadorDoImovel).optional(),
    }),
  })
  .openapi('RegistrarAvaliacaoAmbientalEntrada', {
    description:
      'O autor é o usuário da sessão. O mesmo imóvel não é avaliado duas vezes na ficha.',
  });

export const RegistrarVerificacaoAmbientalEntradaSchema = z
  .object({
    escopo: EscopoDaVerificacaoAmbientalSchema,
    descricaoDoEscopo: texto(T.descricaoDoEscopo).optional(),
    origem: OrigemDaVerificacaoAmbientalSchema,
    fonte: z.object({ nome: texto(T.fonte), situacao: SituacaoDaFonteAmbientalSchema }),
    consultadoEm: z.iso.datetime().openapi({
      description: 'Quando a consulta ou avaliação foi feita. Data no futuro é recusada.',
    }),
    alcance: AlcanceDaVerificacaoAmbientalSchema,
    resultado: ResultadoDaVerificacaoAmbientalSchema,
    motivo: texto(T.motivo)
      .optional()
      .openapi({
        description: `Obrigatório sem conclusão ou com fonte indisponível/desatualizada. ${SEM_CPF}.`,
      }),
    limitacao: texto(T.limitacao)
      .optional()
      .openapi({ description: `Obrigatória fora do alcance \`imovel\`. ${SEM_CPF}.` }),
    evidencias: z.array(EvidenciaAmbientalSchema).max(MAXIMO_DE_EVIDENCIAS).optional(),
    acaoId: z.string().min(1).optional().openapi({
      description: 'Ação de regularização (#57) desta ficha ligada à pendência',
    }),
    proximaProvidencia: texto(T.proximaProvidencia)
      .optional()
      .openapi({
        description: `Obrigatória em todo resultado que não seja \`sem-pendencia-identificada\`. ${SEM_CPF}.`,
      }),
  })
  .openapi('RegistrarVerificacaoAmbientalEntrada', {
    description:
      'Acrescenta uma versão à avaliação; as anteriores são preservadas. O autor é o usuário da sessão.',
  });

export type AvaliacaoAmbientalDto = z.infer<typeof AvaliacaoAmbientalSchema>;
export type AvaliacoesAmbientaisDto = z.infer<typeof AvaliacoesAmbientaisSchema>;
export type RegistroDeVerificacaoAmbientalDto = z.infer<
  typeof RegistroDeVerificacaoAmbientalSchema
>;
export type ResumoDasAvaliacoesAmbientaisDto = z.infer<typeof ResumoDasAvaliacoesAmbientaisSchema>;
export type RegistrarAvaliacaoAmbientalEntradaDto = z.infer<
  typeof RegistrarAvaliacaoAmbientalEntradaSchema
>;
export type RegistrarVerificacaoAmbientalEntradaDto = z.infer<
  typeof RegistrarVerificacaoAmbientalEntradaSchema
>;

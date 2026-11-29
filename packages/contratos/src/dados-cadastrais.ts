import { z } from './zod';

/**
 * Contrato dos dados cadastrais da ficha (família e propriedade).
 * Os enums duplicam os do domínio de propósito; um teste na API garante a sincronia.
 */
export const OrigemDoDadoSchema = z
  .enum(['audio', 'texto', 'foto', 'intermediario'])
  .openapi('OrigemDoDado');

export const ConfirmacaoSchema = z
  .enum(['rascunho', 'confirmado-pelo-agricultor', 'confirmado-pelo-intermediario'])
  .openapi('Confirmacao');

export const TipoDePosseSchema = z
  .enum(['propria', 'arrendada', 'parceria', 'comodato', 'posse', 'assentamento'])
  .openapi('TipoDePosse');

export const AtividadeProdutivaSchema = z
  .enum([
    'lavoura-temporaria',
    'lavoura-permanente',
    'horticultura',
    'fruticultura',
    'pecuaria-de-leite',
    'pecuaria-de-corte',
    'avicultura',
    'suinocultura',
    'piscicultura',
    'apicultura',
    'extrativismo',
    'agroindustria',
    'outra',
  ])
  .openapi('AtividadeProdutiva');

export const ParentescoSchema = z
  .enum(['responsavel', 'conjuge', 'filho-ou-filha', 'pai-ou-mae', 'outro'])
  .openapi('Parentesco');

export const NomeDoCampoSchema = z
  .enum([
    'comunidade',
    'areaHectares',
    'tipoDePosse',
    'atividades',
    'rendaAnualEstimada',
    'linhaDeCredito',
    'objetivo',
    'membros',
  ])
  .openapi('NomeDoCampo');

export const MembroEntradaSchema = z
  .object({
    nome: z.string().min(2),
    parentesco: ParentescoSchema,
    idade: z.number().int().min(0).max(120).optional(),
    dataNascimento: z.iso.date().optional(),
    cpf: z.string().optional(),
  })
  .openapi('MembroEntrada');

/** Na saída, o CPF do membro só aparece mascarado. */
export const MembroSchema = MembroEntradaSchema.omit({ cpf: true })
  .extend({ cpfMascarado: z.string().nullable().openapi({ example: '***.982.247-**' }) })
  .openapi('Membro');

/** Valor aceito na entrada, por campo. A API valida o corpo com o schema do campo da rota. */
export const VALOR_DE_ENTRADA_POR_CAMPO = {
  comunidade: z.string().trim().min(1),
  areaHectares: z.number().positive().openapi({ description: 'Hectares' }),
  tipoDePosse: TipoDePosseSchema,
  atividades: z.array(AtividadeProdutivaSchema).min(1),
  rendaAnualEstimada: z.number().min(0).openapi({ description: 'Reais por ano' }),
  linhaDeCredito: z.string().trim().min(1).openapi({
    description: 'Linha de crédito pretendida (kebab-case); ajuda a escolher o modelo de checklist',
    example: 'pronaf-custeio',
  }),
  objetivo: z.string().trim().min(1).max(500).openapi({
    description: 'O que a família quer fazer com o crédito, nas palavras dela',
    example: 'quero comprar umas vacas de leite',
  }),
  membros: z.array(
    MembroEntradaSchema.extend({
      preservarCpfDaPosicao: z.number().int().nonnegative().optional(),
    }),
  ),
} as const;

const VALOR_DE_SAIDA_POR_CAMPO = {
  ...VALOR_DE_ENTRADA_POR_CAMPO,
  membros: z.array(MembroSchema),
} as const;

const registro = <V extends z.ZodType>(valor: V) =>
  z.object({
    valor,
    origem: OrigemDoDadoSchema,
    confirmacao: ConfirmacaoSchema,
    registradoEm: z.iso.datetime(),
    confirmadoEm: z.iso.datetime().optional(),
    precisaRevisao: z.boolean().openapi({
      description: 'Extraído com confiança baixa: o intermediário deve conferir.',
    }),
  });

const campo = <V extends z.ZodType>(valor: V) =>
  registro(valor).extend({
    evidenciaDeAudio: z
      .object({ transcricao: z.string(), audioDisponivel: z.boolean() })
      .optional(),
    perguntarNovamente: z.boolean().optional(),
    historico: z.array(registro(valor).extend({ substituidoEm: z.iso.datetime() })),
  });

export const DadosCadastraisSchema = z
  .object({
    comunidade: campo(VALOR_DE_SAIDA_POR_CAMPO.comunidade).optional(),
    areaHectares: campo(VALOR_DE_SAIDA_POR_CAMPO.areaHectares).optional(),
    tipoDePosse: campo(VALOR_DE_SAIDA_POR_CAMPO.tipoDePosse).optional(),
    atividades: campo(VALOR_DE_SAIDA_POR_CAMPO.atividades).optional(),
    rendaAnualEstimada: campo(VALOR_DE_SAIDA_POR_CAMPO.rendaAnualEstimada).optional(),
    linhaDeCredito: campo(VALOR_DE_SAIDA_POR_CAMPO.linhaDeCredito).optional(),
    objetivo: campo(VALOR_DE_SAIDA_POR_CAMPO.objetivo).optional(),
    membros: campo(VALOR_DE_SAIDA_POR_CAMPO.membros).optional(),
  })
  .openapi('DadosCadastrais', {
    description:
      'Só os campos já informados aparecem. Cada campo traz origem, confirmação e versões anteriores.',
  });

export const RegistrarDadoEntradaSchema = z
  .object({
    versaoDosMembros: z.iso.datetime().optional(),
    valor: z.union([
      VALOR_DE_ENTRADA_POR_CAMPO.comunidade,
      VALOR_DE_ENTRADA_POR_CAMPO.areaHectares,
      VALOR_DE_ENTRADA_POR_CAMPO.rendaAnualEstimada,
      VALOR_DE_ENTRADA_POR_CAMPO.linhaDeCredito,
      VALOR_DE_ENTRADA_POR_CAMPO.objetivo,
      VALOR_DE_ENTRADA_POR_CAMPO.tipoDePosse,
      VALOR_DE_ENTRADA_POR_CAMPO.atividades,
      VALOR_DE_ENTRADA_POR_CAMPO.membros,
    ]),
  })
  .openapi('RegistrarDadoEntrada', {
    description: 'O tipo de `valor` depende do campo da rota (ver DadosCadastrais).',
  });

/** Schema do corpo para um campo específico (validação de execução). */
export const registrarDadoEntradaDoCampo = <C extends keyof typeof VALOR_DE_ENTRADA_POR_CAMPO>(
  nome: C,
) =>
  z.object({
    valor: VALOR_DE_ENTRADA_POR_CAMPO[nome],
    versaoDosMembros: z.iso.datetime().optional(),
  });

export type NomeDoCampoDto = z.infer<typeof NomeDoCampoSchema>;
export type DadosCadastraisDto = z.infer<typeof DadosCadastraisSchema>;
export type MembroDto = z.infer<typeof MembroSchema>;
export type MembroEntradaDto = z.infer<typeof MembroEntradaSchema>;
export type OrigemDoDadoDto = z.infer<typeof OrigemDoDadoSchema>;
export type ConfirmacaoDto = z.infer<typeof ConfirmacaoSchema>;

export type ValorCadastralDto = z.infer<typeof RegistrarDadoEntradaSchema>['valor'];

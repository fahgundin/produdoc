import { SituacaoDeDocumentoSchema } from './tipos-de-documento';
import { TipoDePosseSchema, AtividadeProdutivaSchema } from './dados-cadastrais';
import { z } from './zod';

/**
 * Contrato do catálogo de requisitos, dos modelos de checklist e do checklist de cada ficha.
 * Os enums duplicam os do domínio de propósito; um teste na API garante a sincronia.
 */
export const SituacaoDoRequisitoSchema = z
  .enum(['ativo', 'inativo'])
  .openapi('SituacaoDoRequisito');

export const CamadaSchema = z
  .number()
  .int()
  .min(1)
  .max(4)
  .openapi('Camada', { description: '1 pessoais, 2 enquadramento, 3 terra, 4 ambiental' });

export const RegraDeAplicabilidadeSchema = z
  .object({
    tiposDePosse: z.array(TipoDePosseSchema).min(1).optional(),
    atividades: z.array(AtividadeProdutivaSchema).min(1).optional(),
    ufs: z.array(z.string().length(2)).min(1).optional(),
    municipios: z.array(z.string().min(1)).min(1).optional(),
    areaMinimaHectares: z.number().min(0).optional().openapi({ description: 'Inclusive' }),
    areaMaximaHectares: z.number().min(0).optional().openapi({ description: 'Exclusive' }),
    linhasDeCredito: z
      .array(z.string().min(1))
      .min(1)
      .optional()
      .openapi({ example: ['pronaf-custeio'] }),
  })
  .openapi('RegraDeAplicabilidade', {
    description:
      'Todos os critérios informados precisam valer (E); dentro de cada lista basta um valor (OU). ' +
      'Critério sem dado no perfil da ficha não vale. Requisito sem regras vale para toda ficha do modelo; ' +
      'com regras, basta uma regra valer.',
  });

const linkDaNorma = z.string().openapi({
  description: 'Norma ou documentação de referência (http/https). Obrigatório.',
  example: 'https://www.gov.br/incra/pt-br',
});

export const PreverAplicabilidadeEntradaSchema = z
  .object({
    regras: z.array(RegraDeAplicabilidadeSchema),
    regrasAnteriores: z.array(RegraDeAplicabilidadeSchema).optional(),
  })
  .openapi('PreverAplicabilidadeEntrada');

const fichaAfetada = z.object({ id: z.string(), nomeResponsavel: z.string() });

export const PrevisaoDeAplicabilidadeSchema = z
  .object({
    passamAAtender: z.array(fichaAfetada),
    deixamDeAtender: z.array(fichaAfetada),
  })
  .openapi('PrevisaoDeAplicabilidade');

export const RequisitoSchema = z
  .object({
    id: z.string(),
    nome: z.string().openapi({ example: 'CPF' }),
    nomeSimples: z.string().openapi({
      description: 'Como o agricultor lê, já com artigo. Texto curado.',
      example: 'o CPF',
    }),
    descricao: z.string(),
    camada: CamadaSchema,
    orgaoEmissor: z.string().nullable(),
    linkDeReferencia: linkDaNorma,
    validadeEmDias: z.number().int().positive().nullable(),
    regras: z.array(RegraDeAplicabilidadeSchema),
    situacao: SituacaoDoRequisitoSchema,
    criadoEm: z.iso.datetime(),
    revisadoEm: z.iso.datetime(),
    revisadoPor: z.string().openapi({ description: 'Id do usuário que revisou por último' }),
  })
  .openapi('Requisito');

export const ListaDeRequisitosSchema = z
  .object({ itens: z.array(RequisitoSchema) })
  .openapi('ListaDeRequisitos');

export const FiltroDeRequisitosSchema = z.object({
  situacao: SituacaoDoRequisitoSchema.optional(),
  camada: z.coerce.number().int().min(1).max(4).optional(),
});

export const CriarRequisitoEntradaSchema = z
  .object({
    nome: z.string(),
    nomeSimples: z.string(),
    descricao: z.string().optional(),
    camada: z.number().int(),
    orgaoEmissor: z.string().optional(),
    linkDeReferencia: linkDaNorma,
    validadeEmDias: z.number().int().optional(),
    regras: z.array(RegraDeAplicabilidadeSchema).optional(),
  })
  .openapi('CriarRequisitoEntrada', {
    description: 'O revisor e a data de revisão vêm da sessão.',
  });

export const RevisarRequisitoEntradaSchema = z
  .object({
    nome: z.string().optional(),
    nomeSimples: z.string().optional(),
    descricao: z.string().optional(),
    camada: z.number().int().optional(),
    orgaoEmissor: z.string().nullable().optional(),
    linkDeReferencia: linkDaNorma.optional(),
    validadeEmDias: z.number().int().nullable().optional(),
    regras: z.array(RegraDeAplicabilidadeSchema).optional(),
  })
  .openapi('RevisarRequisitoEntrada', {
    description: 'Só o que for enviado muda; `null` apaga órgão emissor ou validade.',
  });

export const AlterarSituacaoEntradaSchema = z
  .object({ situacao: SituacaoDoRequisitoSchema })
  .openapi('AlterarSituacaoEntrada');

export const ModeloDeChecklistSchema = z
  .object({
    id: z.string(),
    nome: z.string().openapi({ example: 'Pronaf custeio — MT' }),
    descricao: z.string(),
    uf: z.string().length(2),
    linhaDeCredito: z.string().nullable(),
    requisitoIds: z.array(z.string()).openapi({ description: 'Na ordem em que entram na ficha' }),
    situacao: SituacaoDoRequisitoSchema,
    criadoEm: z.iso.datetime(),
    revisadoEm: z.iso.datetime(),
    revisadoPor: z.string(),
  })
  .openapi('ModeloDeChecklist');

export const ListaDeModelosSchema = z
  .object({ itens: z.array(ModeloDeChecklistSchema) })
  .openapi('ListaDeModelos');

export const FiltroDeModelosSchema = z.object({
  situacao: SituacaoDoRequisitoSchema.optional(),
  uf: z.string().length(2).optional(),
});

export const CriarModeloEntradaSchema = z
  .object({
    nome: z.string(),
    descricao: z.string().optional(),
    uf: z.string().length(2),
    linhaDeCredito: z.string().optional(),
    requisitoIds: z.array(z.string()),
  })
  .openapi('CriarModeloEntrada');

export const RevisarModeloEntradaSchema = z
  .object({
    nome: z.string().optional(),
    descricao: z.string().optional(),
    uf: z.string().length(2).optional(),
    linhaDeCredito: z.string().nullable().optional(),
    requisitoIds: z.array(z.string()).optional(),
  })
  .openapi('RevisarModeloEntrada');

export const ItemDoChecklistSchema = z
  .object({
    id: z
      .string()
      .openapi({ description: 'Único na ficha. Item do catálogo usa o id do requisito.' }),
    requisitoId: z.string().nullable(),
    origem: z.enum(['modelo', 'intermediario']),
    nome: z.string(),
    nomeSimples: z.string(),
    descricao: z.string(),
    camada: CamadaSchema,
    orgaoEmissor: z.string().nullable(),
    linkDeReferencia: z.string().nullable(),
    validadeEmDias: z.number().int().positive().nullable(),
    situacao: SituacaoDeDocumentoSchema,
    observacao: z.string().optional(),
    atualizadoEm: z.iso.datetime(),
    dispensa: z
      .object({ motivo: z.string(), por: z.string(), em: z.iso.datetime() })
      .nullable()
      .openapi({ description: 'Item dispensado não conta para o próximo passo nem o progresso' }),
  })
  .openapi('ItemDoChecklist');

const base = { em: z.iso.datetime(), autor: z.string() };

export const EventoDoChecklistSchema = z
  .discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('modelo-aplicado'),
      ...base,
      modeloId: z.string(),
      itens: z.array(z.string()),
    }),
    z.object({
      tipo: z.literal('item-acrescentado'),
      ...base,
      itemId: z.string(),
      requisitoId: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('item-dispensado'),
      ...base,
      itemId: z.string(),
      motivo: z.string(),
    }),
    z.object({ tipo: z.literal('item-reativado'), ...base, itemId: z.string() }),
    z.object({
      tipo: z.literal('item-alterado'),
      ...base,
      itemId: z.string(),
      alteracoes: z.array(
        z.object({
          campo: z.string(),
          de: z.union([z.string(), z.number()]).nullable(),
          para: z.union([z.string(), z.number()]).nullable(),
        }),
      ),
    }),
    z.object({
      tipo: z.literal('situacao-alterada'),
      ...base,
      itemId: z.string(),
      de: SituacaoDeDocumentoSchema,
      para: SituacaoDeDocumentoSchema,
      observacao: z.string().optional(),
    }),
  ])
  .openapi('EventoDoChecklist');

export const ProntidaoSchema = z
  .object({
    pronta: z.boolean().openapi({
      description:
        'Há item exigido e todos estão conferidos. É prontidão documental, não aprovação de crédito.',
    }),
    exigidos: z.number().int().min(0).openapi({ description: 'Itens não dispensados' }),
    conferidos: z.number().int().min(0),
    pendentes: z.number().int().min(0),
    enviados: z.number().int().min(0),
    irregulares: z.number().int().min(0),
    camadas: z
      .array(
        z.object({
          camada: CamadaSchema,
          exigidos: z.number().int().min(0),
          conferidos: z.number().int().min(0),
        }),
      )
      .openapi({ description: 'Só as camadas com item exigido, em ordem' }),
  })
  .openapi('Prontidao');

export const ChecklistDaFichaSchema = z
  .object({
    modeloId: z.string().nullable().openapi({ description: 'Último modelo aplicado' }),
    itens: z.array(ItemDoChecklistSchema).openapi({
      description: 'Inclui dispensados; na ordem das camadas. Cópia independente do catálogo.',
    }),
    historico: z
      .array(EventoDoChecklistSchema)
      .openapi({ description: 'Do mais antigo ao mais novo' }),
    prontidao: ProntidaoSchema.optional().openapi({
      description: 'O quanto falta (#19). A API sempre envia o campo.',
    }),
  })
  .openapi('ChecklistDaFicha');

export const MontarChecklistEntradaSchema = z
  .object({
    modeloId: z.string().optional(),
    simular: z.boolean().optional(),
    itensPrevistos: z.array(z.string()).optional(),
    modeloPrevisto: z.string().nullable().optional(),
  })
  .openapi('MontarChecklistEntrada', {
    description:
      'Sem `modeloId`, o modelo é escolhido pela UF e pela linha de crédito da ficha. ' +
      'Só inclui o que falta: nunca remove nem reabre item.',
  });

const camposDoItemAvulso = {
  nome: z.string(),
  nomeSimples: z.string(),
  descricao: z.string().optional(),
  camada: z.number().int(),
  orgaoEmissor: z.string().optional(),
  linkDeReferencia: z.string().optional(),
  validadeEmDias: z.number().int().optional(),
};

export const AcrescentarItemEntradaSchema = z
  .union([z.object({ requisitoId: z.string() }), z.object(camposDoItemAvulso)])
  .openapi('AcrescentarItemEntrada', {
    description:
      'Um requisito ativo do catálogo (`requisitoId`) ou uma exigência avulsa só desta ficha.',
  });

export const AlterarItemEntradaSchema = z
  .object({
    nome: z.string().optional(),
    nomeSimples: z.string().optional(),
    descricao: z.string().optional(),
    camada: z.number().int().optional(),
    orgaoEmissor: z.string().nullable().optional(),
    linkDeReferencia: z.string().optional(),
    validadeEmDias: z.number().int().nullable().optional(),
  })
  .openapi('AlterarItemEntrada', { description: 'Altera o item só nesta ficha.' });

export const DispensarItemEntradaSchema = z
  .object({ motivo: z.string() })
  .openapi('DispensarItemEntrada');

export type SituacaoDeDocumentoDto = z.infer<typeof SituacaoDeDocumentoSchema>;
export type SituacaoDoRequisitoDto = z.infer<typeof SituacaoDoRequisitoSchema>;
export type RegraDeAplicabilidadeDto = z.infer<typeof RegraDeAplicabilidadeSchema>;
export type RequisitoDto = z.infer<typeof RequisitoSchema>;
export type ListaDeRequisitosDto = z.infer<typeof ListaDeRequisitosSchema>;
export type CriarRequisitoEntradaDto = z.infer<typeof CriarRequisitoEntradaSchema>;
export type RevisarRequisitoEntradaDto = z.infer<typeof RevisarRequisitoEntradaSchema>;
export type ModeloDeChecklistDto = z.infer<typeof ModeloDeChecklistSchema>;
export type ListaDeModelosDto = z.infer<typeof ListaDeModelosSchema>;
export type CriarModeloEntradaDto = z.infer<typeof CriarModeloEntradaSchema>;
export type RevisarModeloEntradaDto = z.infer<typeof RevisarModeloEntradaSchema>;
export type ItemDoChecklistDto = z.infer<typeof ItemDoChecklistSchema>;
export type EventoDoChecklistDto = z.infer<typeof EventoDoChecklistSchema>;
export type ChecklistDaFichaDto = z.infer<typeof ChecklistDaFichaSchema>;
export type AcrescentarItemEntradaDto = z.infer<typeof AcrescentarItemEntradaSchema>;
export type AlterarItemEntradaDto = z.infer<typeof AlterarItemEntradaSchema>;

export type PreverAplicabilidadeEntradaDto = z.infer<typeof PreverAplicabilidadeEntradaSchema>;
export type PrevisaoDeAplicabilidadeDto = z.infer<typeof PrevisaoDeAplicabilidadeSchema>;
export type MontarChecklistEntradaDto = z.infer<typeof MontarChecklistEntradaSchema>;

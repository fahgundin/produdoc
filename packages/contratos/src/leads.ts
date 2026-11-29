import { NomeDoCampoSchema } from './dados-cadastrais';
import { AssuntoDoItemSchema, IndicadorDeValidacaoSchema, SituacaoDoItemSchema } from './validacao';
import { z } from './zod';

/** Contrato da caixa de leads (#17): fichas em `novo-lead` que ainda esperam o intermediário. */
export const LeadSchema = z
  .object({
    id: z.string().openapi({ description: 'Id da ficha' }),
    nomeResponsavel: z.string(),
    municipio: z.string(),
    uf: z.string().length(2),
    primeiroContatoEm: z.iso.datetime(),
    leadDesde: z.iso.datetime().openapi({ description: 'Quando a ficha virou lead' }),
    instituicaoId: z.string().nullable(),
    intermediarioId: z.string().nullable(),
    coletado: z
      .object({
        cpfInformado: z.boolean(),
        campos: z
          .array(NomeDoCampoSchema)
          .openapi({ description: 'Dados cadastrais já preenchidos. Só os nomes, sem valores.' }),
        documentosRecebidos: z
          .number()
          .int()
          .min(0)
          .openapi({ description: 'Itens do checklist enviados ou conferidos' }),
        documentosExigidos: z
          .number()
          .int()
          .min(0)
          .openapi({ description: 'Itens do checklist não dispensados' }),
      })
      .openapi({ description: 'Resumo do que já foi coletado' }),
    indicadorDeValidacao: IndicadorDeValidacaoSchema.nullable(),
    pontosDeAtencao: z
      .array(z.object({ assunto: AssuntoDoItemSchema, situacao: SituacaoDoItemSchema }))
      .openapi({
        description:
          'Itens do relatório do validador que não estão `ok`. Sem o texto livre (justificativa e evidência): a lista não entra na trilha de acesso.',
      }),
    semResponsavelAlemDoPrazo: z.boolean().openapi({
      description: 'Sem intermediário responsável há mais de `diasParaAlerta` dias',
    }),
  })
  .openapi('Lead');

export const ListaDeLeadsSchema = z
  .object({
    diasParaAlerta: z.number().int().min(1),
    itens: z
      .array(LeadSchema)
      .openapi({ description: 'Sem responsável primeiro; depois, quem espera há mais tempo' }),
  })
  .openapi('ListaDeLeads');

export const TAMANHO_MAXIMO_DO_MOTIVO = 500;

export const DescartarLeadEntradaSchema = z
  .object({
    motivo: z.string().max(TAMANHO_MAXIMO_DO_MOTIVO).openapi({
      description: 'Obrigatório; fica na linha do tempo, com CPF mascarado',
    }),
  })
  .openapi('DescartarLeadEntrada');

export const AtribuirLeadEntradaSchema = z
  .object({ intermediarioId: z.string().min(1) })
  .openapi('AtribuirLeadEntrada');

export const ColegaSchema = z.object({ id: z.string(), nome: z.string() }).openapi('Colega');

export const ListaDeColegasSchema = z
  .object({ itens: z.array(ColegaSchema) })
  .openapi('ListaDeColegas');

export type LeadDto = z.infer<typeof LeadSchema>;
export type ListaDeLeadsDto = z.infer<typeof ListaDeLeadsSchema>;
export type DescartarLeadEntradaDto = z.infer<typeof DescartarLeadEntradaSchema>;
export type AtribuirLeadEntradaDto = z.infer<typeof AtribuirLeadEntradaSchema>;
export type ColegaDto = z.infer<typeof ColegaSchema>;
export type ListaDeColegasDto = z.infer<typeof ListaDeColegasSchema>;

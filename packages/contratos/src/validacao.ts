import { NomeDoCampoSchema } from './dados-cadastrais';
import { z } from './zod';

/**
 * Relatório de validação do cadastro (#26). Os enums duplicam os do domínio de propósito; um teste
 * na API garante a sincronia. O relatório só aponta: não altera dado nem orienta o agricultor.
 */
export const SituacaoDoItemSchema = z
  .enum(['ok', 'faltando', 'inconsistente', 'perguntar-ao-agricultor'])
  .openapi('SituacaoDoItemDeValidacao');

export const AssuntoDoItemSchema = z
  .union([NomeDoCampoSchema, z.enum(['municipio', 'cpf', 'documentos', 'geral'])])
  .openapi('AssuntoDoItemDeValidacao');

export const IndicadorDeValidacaoSchema = z
  .enum(['pronto', 'precisa-de-atencao'])
  .openapi('IndicadorDeValidacao', {
    description:
      '`pronto`: todos os itens ok. `precisa-de-atencao`: algum item falta, destoa ou precisa ser perguntado de novo ao agricultor.',
  });

export const ItemDeValidacaoSchema = z
  .object({
    assunto: AssuntoDoItemSchema,
    situacao: SituacaoDoItemSchema,
    justificativa: z.string().openapi({ description: 'Por que o item está nessa situação.' }),
    evidencia: z.string().openapi({
      description: 'O dado ou o trecho da fala que sustenta a justificativa. Nunca traz CPF.',
    }),
    origem: z.enum(['verificacao', 'agente']).openapi({
      description:
        '`verificacao`: regra determinística. `agente`: validador (regras de leitura ou IA).',
    }),
  })
  .openapi('ItemDeValidacao');

export const RelatorioDeValidacaoSchema = z
  .object({
    geradoEm: z.iso.datetime(),
    indicador: IndicadorDeValidacaoSchema,
    validador: z.string().openapi({ example: 'regras-v1' }),
    itens: z.array(ItemDeValidacaoSchema),
  })
  .openapi('RelatorioDeValidacao');

export type ItemDeValidacaoDto = z.infer<typeof ItemDeValidacaoSchema>;
export type RelatorioDeValidacaoDto = z.infer<typeof RelatorioDeValidacaoSchema>;
export type IndicadorDeValidacaoDto = z.infer<typeof IndicadorDeValidacaoSchema>;

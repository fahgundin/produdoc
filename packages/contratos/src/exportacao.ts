import { z } from './zod';

/** Contrato da exportação da ficha (docs/contratos/README.md, seção "Exportação da ficha"). */
export const FormatoDeExportacaoSchema = z.enum(['pdf', 'csv']).openapi('FormatoDeExportacao');

export const ExportarFichaConsultaSchema = z.object({ formato: FormatoDeExportacaoSchema });

export const TIPO_DE_CONTEUDO_DA_EXPORTACAO = {
  pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8',
} as const;

/**
 * Colunas do CSV, nesta ordem, haja ou não dado. Renomear, reordenar ou retirar coluna é mudança
 * incompatível do contrato.
 */
export const COLUNAS_DO_CSV_DA_FICHA = [
  'Seção',
  'Grupo',
  'Campo',
  'Valor',
  'Situação',
  'Órgão emissor',
  'Observação',
] as const;

export type FormatoDeExportacaoDto = z.infer<typeof FormatoDeExportacaoSchema>;

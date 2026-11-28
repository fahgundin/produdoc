import { FichaDetalheSchema } from './fichas';
import { z } from './zod';

export const TermoDeEmbargoSchema = z
  .object({
    numero: z.string().openapi({ example: '569404-E' }),
    data: z.string().optional().openapi({ description: 'AAAA-MM-DD', example: '2025-01-10' }),
    uf: z.string().optional(),
    municipio: z.string().optional(),
  })
  .openapi('TermoDeEmbargo');

/** Resultado da checagem de embargo do Ibama de uma ficha (já gravado no documento `consulta-embargo`). */
export const ChecagemDeEmbargoSchema = z
  .object({
    situacao: z
      .enum(['conferido', 'irregular'])
      .openapi({ description: 'conferido = sem embargo ativo; irregular = há termo ativo' }),
    dataDaBase: z
      .string()
      .openapi({ description: 'Data (AAAA-MM-DD) da base do Ibama usada', example: '2026-11-27' }),
    termos: z.array(TermoDeEmbargoSchema),
    ficha: FichaDetalheSchema,
  })
  .openapi('ChecagemDeEmbargo');

export type ChecagemDeEmbargoDto = z.infer<typeof ChecagemDeEmbargoSchema>;

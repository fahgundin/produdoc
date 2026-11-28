import { z } from './zod';

export const TipoDeDocumentoSchema = z
  .enum([
    'cpf',
    'identidade',
    'comprovante-residencia',
    'caf',
    'comprovante-terra',
    'car',
    'consulta-embargo',
  ])
  .openapi('TipoDeDocumento');

export const SituacaoDeDocumentoSchema = z
  .enum(['pendente', 'enviado', 'conferido', 'irregular'])
  .openapi('SituacaoDeDocumento');

import { z } from './zod';

const SobrePapel = z.enum(['tem', 'nao-tem', 'nao-sabe']);

export const AtendimentoSemCarSchema = z
  .object({
    etapa: z.enum([
      'municipio',
      'imovel',
      'confirmar-imovel',
      'tem-car',
      'nunca-fez',
      'relacao',
      'documento-da-terra',
      'mapa',
      'identificacao',
      'confirmar-plano',
      'concluido',
      'encerrado',
    ]),
    iniciadoEm: z.iso.datetime(),
    semCarRelatado: z
      .boolean()
      .openapi({ description: 'A família disse que não tem CAR; não é resultado de consulta' }),
    imovel: z.string().optional(),
    relacao: z.enum(['propria', 'posse', 'arrendada', 'assentamento']).optional(),
    documentoDaTerra: SobrePapel.optional(),
    nomeDoDocumento: z.string().optional(),
    mapa: SobrePapel.optional(),
    identificacao: SobrePapel.optional(),
    cpfRecusado: z.boolean().optional(),
    pausado: z.boolean().optional(),
    encerramento: z.enum(['cadastro-existente', 'outra-uf']).optional(),
    planoConfirmadoEm: z.iso.datetime().optional(),
    versaoDaOrientacao: z.string().optional(),
    pendencias: z.array(
      z.enum([
        'orientacao-especifica',
        'documento-da-terra',
        'mapa',
        'identificacao',
        'conferencia',
      ]),
    ),
  })
  .openapi('AtendimentoSemCar');

export type AtendimentoSemCarDto = z.infer<typeof AtendimentoSemCarSchema>;

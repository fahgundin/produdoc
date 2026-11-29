import { RegraDeAplicabilidadeSchema } from './checklist';
import { z } from './zod';

/**
 * Contrato das orientações de regularização por requisito do catálogo (#54): finalidade, passos,
 * documentos a levar e onde ser atendido, com fonte, revisor, data de revisão e versão.
 * Os enums duplicam os do domínio de propósito; um teste na API garante a sincronia.
 */
export const EstadoDaOrientacaoSchema = z
  .enum(['rascunho', 'publicado', 'retirado'])
  .openapi('EstadoDaOrientacao', {
    description: 'Só a versão publicada é usada no atendimento.',
  });

export const TipoDeCanalSchema = z
  .enum(['presencial', 'telefone', 'site', 'whatsapp', 'email'])
  .openapi('TipoDeCanal');

const CanalSchema = z.object({
  tipo: TipoDeCanalSchema,
  descricao: z.string().openapi({ example: 'Escritório municipal da Empaer' }),
});

const AtendimentoSchema = z.object({
  servico: z.string().openapi({ example: 'Emissão do CAF' }),
  canais: z.array(CanalSchema),
});

const fonte = z.string().openapi({
  description: 'Link consultável (http/https) da fonte oficial. Obrigatório.',
  example: 'https://www.gov.br/agricultura/pt-br',
});

export const ConteudoDaOrientacaoEntradaSchema = z
  .object({
    uf: z.string().length(2),
    municipios: z
      .array(z.string())
      .optional()
      .openapi({ description: 'Sem municípios, vale para toda a UF' }),
    regras: z.array(RegraDeAplicabilidadeSchema).optional().openapi({
      description:
        'Regras sobre o perfil da ficha (sem ufs nem municipios: a região vai em uf/municipios)',
    }),
    finalidade: z.string(),
    passos: z.array(z.string()),
    documentosNecessarios: z.array(z.string()).optional(),
    atendimento: AtendimentoSchema,
    fonte,
  })
  .openapi('ConteudoDaOrientacaoEntrada');

export const ConteudoDaOrientacaoSchema = z
  .object({
    uf: z.string().length(2),
    municipios: z.array(z.string()).nullable(),
    regras: z.array(RegraDeAplicabilidadeSchema),
    finalidade: z.string(),
    passos: z.array(z.string()).min(1),
    documentosNecessarios: z.array(z.string()),
    atendimento: AtendimentoSchema,
    fonte,
  })
  .openapi('ConteudoDaOrientacao');

const pessoaEData = z.object({ por: z.string(), em: z.iso.datetime() });

export const VersaoDaOrientacaoSchema = z
  .object({
    versao: z.number().int().positive(),
    estado: EstadoDaOrientacaoSchema,
    conteudo: ConteudoDaOrientacaoSchema,
    redigidaPor: z.string(),
    redigidaEm: z.iso.datetime(),
    revisao: pessoaEData
      .nullable()
      .openapi({ description: 'Quem revisou e publicou, e quando. Nula só no rascunho.' }),
    retirada: pessoaEData.extend({ motivo: z.string() }).nullable(),
  })
  .openapi('VersaoDaOrientacao');

export const OrientacaoDeRegularizacaoSchema = z
  .object({
    id: z.string(),
    requisitoId: z.string(),
    criadoEm: z.iso.datetime(),
    atualizadaEm: z.iso.datetime(),
    versaoPublicada: z
      .number()
      .int()
      .positive()
      .nullable()
      .openapi({ description: 'A versão usada no atendimento; nula se nenhuma está publicada' }),
    versoes: z.array(VersaoDaOrientacaoSchema).openapi({ description: 'Todas, da mais antiga' }),
  })
  .openapi('OrientacaoDeRegularizacao');

export const ListaDeOrientacoesSchema = z
  .object({ itens: z.array(OrientacaoDeRegularizacaoSchema) })
  .openapi('ListaDeOrientacoes');

export const FiltroDeOrientacoesSchema = z.object({ requisitoId: z.string().optional() });

export const CriarOrientacaoEntradaSchema = z
  .object({ requisitoId: z.string(), conteudo: ConteudoDaOrientacaoEntradaSchema })
  .openapi('CriarOrientacaoEntrada', {
    description: 'Nasce como rascunho na versão 1. Quem redigiu vem da sessão.',
  });

export const RedigirOrientacaoEntradaSchema = z
  .object({ conteudo: ConteudoDaOrientacaoEntradaSchema })
  .openapi('RedigirOrientacaoEntrada', {
    description:
      'Substitui o rascunho aberto ou, se não houver, abre a próxima versão. A publicada não muda.',
  });

export const PublicarOrientacaoEntradaSchema = z
  .object({
    versao: z.number().int().positive().openapi({ description: 'A versão do rascunho revisado' }),
  })
  .openapi('PublicarOrientacaoEntrada');

export const RetirarOrientacaoEntradaSchema = z
  .object({ motivo: z.string() })
  .openapi('RetirarOrientacaoEntrada');

export const VersaoHistoricaDaOrientacaoSchema = VersaoDaOrientacaoSchema.extend({
  orientacaoId: z.string(),
  requisitoId: z.string(),
}).openapi('VersaoHistoricaDaOrientacao');

export const OrientacaoDaPendenciaSchema = z
  .discriminatedUnion('tipo', [
    z.object({
      tipo: z.literal('orientacao'),
      requisitoId: z.string(),
      orientacaoId: z.string(),
      versao: VersaoDaOrientacaoSchema.openapi({
        description: 'Versão publicada entregue; guarde orientacaoId + versao.versao',
      }),
    }),
    z.object({
      tipo: z.literal('sem-orientacao-confiavel'),
      requisitoId: z.string().nullable().openapi({ description: 'Nulo em item avulso' }),
      motivo: z.enum(['ausente', 'conflito']),
      encaminhamento: z.literal('humano'),
    }),
  ])
  .openapi('OrientacaoDaPendencia', {
    description:
      'Orientação publicada que vale para o perfil e a região da ficha. Sem conteúdo publicado ' +
      'aplicável, ou com duas orientações igualmente específicas (conflito), não há orientação ' +
      'confiável: encaminhar a uma pessoa.',
  });

export type OrientacaoDeRegularizacaoDto = z.infer<typeof OrientacaoDeRegularizacaoSchema>;
export type VersaoDaOrientacaoDto = z.infer<typeof VersaoDaOrientacaoSchema>;
export type ListaDeOrientacoesDto = z.infer<typeof ListaDeOrientacoesSchema>;
export type VersaoHistoricaDaOrientacaoDto = z.infer<typeof VersaoHistoricaDaOrientacaoSchema>;
export type OrientacaoDaPendenciaDto = z.infer<typeof OrientacaoDaPendenciaSchema>;

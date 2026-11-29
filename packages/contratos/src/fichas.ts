import { AcaoDeRegularizacaoSchema } from './acoes';
import { EtapaSchema } from './acompanhamento';
import { AtendimentoSemCarSchema } from './atendimento-sem-car';
import { ImpedimentoSchema, ResumoDeImpedimentosSchema } from './impedimentos';
import { ChecklistDaFichaSchema, ItemDoChecklistSchema } from './checklist';
import { DadosCadastraisSchema, NomeDoCampoSchema } from './dados-cadastrais';
import { EventoDaFichaSchema } from './linha-do-tempo';
import { SituacaoDeDocumentoSchema, TipoDeDocumentoSchema } from './tipos-de-documento';
import { IndicadorDeValidacaoSchema, RelatorioDeValidacaoSchema } from './validacao';
import { z } from './zod';

/**
 * Contrato v1 das fichas.
 * Estes enums DUPLICAM de propósito os do domínio: o contrato é a forma pública e só muda
 * com PR que altere docs/contratos (ver docs/contratos/README.md). Um teste garante que estão em sincronia.
 */
export { SituacaoDeDocumentoSchema, TipoDeDocumentoSchema };
export type TipoDeDocumentoDto = z.infer<typeof TipoDeDocumentoSchema>;

export const DocumentoSchema = z
  .object({
    tipo: TipoDeDocumentoSchema,
    camada: z.number().int().min(1).max(4),
    situacao: SituacaoDeDocumentoSchema,
    observacao: z.string().optional(),
    atualizadoEm: z.iso.datetime(),
  })
  .openapi('Documento');

export const FichaResumoSchema = z
  .object({
    id: z.string(),
    nomeResponsavel: z.string(),
    municipio: z.string(),
    uf: z.string().length(2),
    origem: z.enum(['whatsapp', 'painel']),
    progresso: z
      .number()
      .int()
      .min(0)
      .max(100)
      .openapi({ description: '% dos itens do checklist (não dispensados) conferidos' }),
    proximoPasso: ItemDoChecklistSchema.nullable().openapi({
      description: 'Próximo item do checklist da ficha (irregular primeiro, depois pendente)',
    }),
    etapa: EtapaSchema,
    aguardandoResposta: z.boolean().openapi({
      description:
        'Há mensagem encaminhada para uma pessoa que ainda não foi respondida por uma pessoa',
    }),
    possivelLead: z.boolean().optional().openapi({
      description:
        'A família consentiu e contou a história, a ficha ainda não é lead e nenhuma pessoa respondeu (#125). A API sempre envia o campo.',
    }),
    interpretandoHistoria: z.boolean().optional().openapi({
      description:
        'A história está sendo transcrita e lida agora (#125). A API sempre envia o campo.',
    }),
    instituicaoId: z.string().nullable(),
    intermediarioId: z.string().nullable(),
    indicadorDeValidacao: IndicadorDeValidacaoSchema.nullable().optional().openapi({
      description:
        'Resultado da validação do cadastro (#26); `null` enquanto a ficha não foi validada (ficha do painel ou ainda em coleta). A API sempre envia o campo.',
    }),
    atualizadaEm: z.iso.datetime(),
  })
  .openapi('FichaResumo');

export const FichaDetalheSchema = FichaResumoSchema.extend({
  telefone: z.string().openapi({ example: '5565999990001' }),
  cpfMascarado: z.string().nullable().openapi({ example: '***.982.247-**' }),
  checklist: ChecklistDaFichaSchema,
  acoes: z.array(AcaoDeRegularizacaoSchema).optional().openapi({
    description:
      'Ações de regularização das pendências (#57), abertas e concluídas, na ordem de criação. A API sempre envia o campo.',
  }),
  impedimentos: z.array(ImpedimentoSchema).optional().openapi({
    description:
      'Impedimentos além da documentação (#76), abertos e fechados, na ordem de registro. A API sempre envia o campo.',
  }),
  resumoDeImpedimentos: ResumoDeImpedimentosSchema.optional().openapi({
    description:
      'Prontidão documental e impedimentos lado a lado, sem que um decida o outro. A API sempre envia o campo.',
  }),
  dadosCadastrais: DadosCadastraisSchema,
  camposSemResposta: z.array(NomeDoCampoSchema).optional().openapi({
    description:
      'Perguntados pelo WhatsApp que a família não soube ou não conseguiu responder (#12). A API sempre envia o campo.',
  }),
  eventos: z
    .array(EventoDaFichaSchema)
    .openapi({ description: 'Linha do tempo, do mais antigo ao mais novo' }),
  botPausadoAte: z.iso.datetime().nullable().optional().openapi({
    description:
      'Até quando o bot não responde porque um técnico está conversando (#124); `null` se devolvido ou se ninguém escreveu. Pode estar no passado. A API sempre envia o campo.',
  }),
  validacao: RelatorioDeValidacaoSchema.nullable().optional().openapi({
    description:
      'Relatório do validador anexado ao lead (#26); `null` enquanto a ficha não foi validada. A API sempre envia o campo.',
  }),
  atendimentoSemCar: AtendimentoSemCarSchema.nullable().optional().openapi({
    description:
      'Roteiro de quem não tem CAR (#96): relatos da família, não conferidos; `null` se não houve. A API sempre envia o campo.',
  }),
  criadaEm: z.iso.datetime(),
}).openapi('FichaDetalhe');

export const FichaAposAtualizarDocumentoSchema = FichaDetalheSchema.extend({
  avisoNaoEnviado: z.boolean().optional().openapi({
    description:
      '`true` quando a mudança foi salva mas o aviso ao agricultor não saiu. A API sempre envia o campo.',
  }),
}).openapi('FichaAposAtualizarDocumento');

export const ListaDeFichasSchema = z
  .object({ itens: z.array(FichaResumoSchema) })
  .openapi('ListaDeFichas');

export const SituacaoDePendenciaSchema = z
  .enum(['pendente', 'enviado', 'irregular'])
  .openapi('SituacaoDePendencia');

export const FiltroDeFichasSchema = z.object({
  pendencia: z.string().min(1).optional().openapi({
    description:
      'Id do requisito: só fichas em que ele está no checklist, não dispensado e ainda não conferido (#19)',
    example: 'car',
  }),
  situacaoDaPendencia: SituacaoDePendenciaSchema.optional().openapi({
    description: 'Situação do item pendente; sem `pendencia`, vale para qualquer item',
  }),
  uf: z.string().length(2).optional(),
  municipio: z.string().optional(),
  etapa: EtapaSchema.optional(),
  instituicaoId: z.string().optional(),
});

export const CriarFichaEntradaSchema = z
  .object({
    nomeResponsavel: z.string().min(2),
    telefone: z.string().openapi({ example: '(65) 99999-0001' }),
    cpf: z.string().optional(),
    municipio: z.string(),
    uf: z.string().length(2),
  })
  .openapi('CriarFichaEntrada');

export const EnviarBoasVindasEntradaSchema = z
  .object({
    consentimentoConfirmado: z.boolean().openapi({
      description:
        'O intermediário confirma que a família autorizou receber mensagens neste WhatsApp. Sem `true`, nada é enviado (422 CONSENTIMENTO_NAO_CONFIRMADO).',
    }),
  })
  .openapi('EnviarBoasVindasEntrada');

export const BoasVindasEnviadasSchema = z
  .object({ enviadaEm: z.iso.datetime() })
  .openapi('BoasVindasEnviadas');

export const AtualizarDocumentoEntradaSchema = z
  .object({
    situacao: SituacaoDeDocumentoSchema,
    observacao: z.string().optional(),
  })
  .openapi('AtualizarDocumentoEntrada');

export const ErroSchema = z
  .object({
    codigo: z.string().openapi({ example: 'FICHA_NAO_ENCONTRADA' }),
    mensagem: z.string(),
    campos: z
      .array(z.object({ campo: z.string(), motivo: z.string() }))
      .optional()
      .openapi({
        description:
          'Só em ENTRADA_INVALIDA: cada campo do corpo recusado, com o caminho (ex.: `uf`) e o motivo.',
      }),
  })
  .openapi('Erro');

export type FichaResumoDto = z.infer<typeof FichaResumoSchema>;
export type FichaDetalheDto = z.infer<typeof FichaDetalheSchema>;
export type FichaAposAtualizarDocumentoDto = z.infer<typeof FichaAposAtualizarDocumentoSchema>;
export type ListaDeFichasDto = z.infer<typeof ListaDeFichasSchema>;
export type CriarFichaEntradaDto = z.infer<typeof CriarFichaEntradaSchema>;
export type EnviarBoasVindasEntradaDto = z.infer<typeof EnviarBoasVindasEntradaSchema>;
export type BoasVindasEnviadasDto = z.infer<typeof BoasVindasEnviadasSchema>;
export type AtualizarDocumentoEntradaDto = z.infer<typeof AtualizarDocumentoEntradaSchema>;
export type ErroDto = z.infer<typeof ErroSchema>;
export type SituacaoDePendenciaDto = z.infer<typeof SituacaoDePendenciaSchema>;
export type FiltroDeFichasDto = z.infer<typeof FiltroDeFichasSchema>;

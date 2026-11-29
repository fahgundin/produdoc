import { CampoAlteravelDaAcaoSchema, EstadoDaAcaoSchema } from './acoes';
import {
  CampoAlteravelDoImpedimentoSchema,
  EstadoDoImpedimentoSchema,
  OrigemDoImpedimentoSchema,
  TipoDeImpedimentoSchema,
} from './impedimentos';
import { EtapaSchema } from './acompanhamento';
import { NomeDoCampoSchema } from './dados-cadastrais';
import { SituacaoDeDocumentoSchema, TipoDeDocumentoSchema } from './tipos-de-documento';
import { z } from './zod';

/**
 * Linha do tempo da ficha: tudo o que aconteceu com a família, do mais antigo ao mais novo.
 * O `autor` é o id do intermediário, `sistema` (automações e bot) ou `agricultor` (mensagem recebida).
 */
const base = { em: z.iso.datetime(), autor: z.string() };
/** Eventos das ações de regularização (#57): apontam a ação e a pendência. */
const baseDaAcao = { ...base, acaoId: z.string(), itemId: z.string() };
/** Eventos dos impedimentos (#76): apontam o impedimento e o tipo dele. */
const baseDoImpedimento = {
  ...base,
  impedimentoId: z.string(),
  impedimento: TipoDeImpedimentoSchema,
};

export const EventoDaFichaSchema = z
  .discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('ficha-criada'), ...base, origem: z.enum(['whatsapp', 'painel']) }),
    z.object({
      tipo: z.literal('etapa-alterada'),
      ...base,
      de: EtapaSchema,
      para: EtapaSchema,
      observacao: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('ficha-atribuida'),
      ...base,
      instituicaoId: z.string(),
      intermediarioId: z.string().optional(),
      observacao: z.string().optional(),
      motivo: z.enum(['convite', 'citacao', 'municipio', 'reencaminhado']).optional().openapi({
        description:
          'Roteamento do lead (#27): `convite` (QR da instituição), `citacao` (instituição ou pessoa citada pelo agricultor, ou escolhida por ele), `municipio` (única instituição do município) ou `reencaminhado` (o intermediário passou a outra instituição). Ausente na atribuição manual dentro da instituição.',
      }),
    }),
    z.object({
      tipo: z.literal('exclusao-de-dados-pedida'),
      ...base,
    }),
    z.object({
      tipo: z.literal('boas-vindas-enviada'),
      ...base,
      telefone: z.string(),
      consentimentoConfirmadoPor: z.string(),
    }),
    z.object({
      tipo: z.literal('mensagem-recebida'),
      ...base,
      formato: z.enum(['texto', 'transcricao']).openapi({
        description: 'Transcrição de áudio é rascunho: pode ter erros e nunca vira dado sozinha.',
      }),
      texto: z.string().openapi({ description: 'CPF digitado pelo agricultor vem mascarado' }),
      encaminhada: z.boolean().openapi({
        description: 'Passada para uma pessoa; fica em destaque até alguém responder.',
      }),
    }),
    z.object({
      tipo: z.literal('mensagem-enviada'),
      ...base,
      texto: z.string(),
      automatica: z.boolean().openapi({
        description: 'Resposta do bot ou aviso automático. Só a resposta de uma pessoa é `false`.',
      }),
    }),
    z.object({
      tipo: z.literal('documento-alterado'),
      ...base,
      documento: TipoDeDocumentoSchema,
      de: SituacaoDeDocumentoSchema,
      para: SituacaoDeDocumentoSchema,
      observacao: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('dado-alterado'),
      ...base,
      campo: NomeDoCampoSchema,
      acao: z.enum(['registrado', 'confirmado']),
    }),
    z.object({ tipo: z.literal('acao-criada'), ...baseDaAcao, descricao: z.string() }),
    z.object({
      tipo: z.literal('acao-alterada'),
      ...baseDaAcao,
      alteracoes: z.array(
        z.object({
          campo: CampoAlteravelDaAcaoSchema,
          de: z.string().nullable(),
          para: z.string().nullable(),
        }),
      ),
    }),
    z.object({
      tipo: z.literal('estado-da-acao-alterado'),
      ...baseDaAcao,
      de: EstadoDaAcaoSchema,
      para: EstadoDaAcaoSchema.openapi({
        description: 'Chegar a `concluida` é concluir; sair dela é reabrir.',
      }),
      justificativa: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('impedimento-registrado'),
      ...baseDoImpedimento,
      origem: OrigemDoImpedimentoSchema,
      estado: EstadoDoImpedimentoSchema,
      justificativa: z.string().optional(),
    }),
    z.object({
      tipo: z.literal('impedimento-alterado'),
      ...baseDoImpedimento,
      alteracoes: z.array(
        z.object({
          campo: CampoAlteravelDoImpedimentoSchema,
          de: z.string(),
          para: z.string(),
        }),
      ),
    }),
    z.object({
      tipo: z.literal('estado-do-impedimento-alterado'),
      ...baseDoImpedimento,
      de: EstadoDoImpedimentoSchema,
      para: EstadoDoImpedimentoSchema.openapi({
        description: 'Chegar a `resolvido` ou `descartado` é fechar; sair deles é reabrir.',
      }),
      origem: OrigemDoImpedimentoSchema,
      justificativa: z.string().optional(),
    }),
  ])
  .openapi('EventoDaFicha');

/**
 * O autor é o usuário da sessão. A mensagem sai pelo mesmo número do WhatsApp da plataforma.
 * O tamanho (1 a 4096 caracteres, sem contar espaços nas pontas) é regra do domínio e volta como
 * `MENSAGEM_VAZIA` ou `MENSAGEM_LONGA_DEMAIS`; CPF no texto é mascarado na linha do tempo.
 */
export const EnviarMensagemEntradaSchema = z
  .object({
    texto: z.string().openapi({ description: '1 a 4096 caracteres (regra do domínio)' }),
  })
  .openapi('EnviarMensagemEntrada');

export type EventoDaFichaDto = z.infer<typeof EventoDaFichaSchema>;
export type EnviarMensagemEntradaDto = z.infer<typeof EnviarMensagemEntradaSchema>;

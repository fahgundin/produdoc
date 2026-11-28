import { FichaDetalheSchema } from './fichas';
import { z } from './zod';

/**
 * Contrato do painel de debug (#32). SÓ EM DESENVOLVIMENTO: as rotas não existem em produção nem
 * com DEBUG_PAINEL desligado. Ver docs/debug.md.
 */
export const EstadoDoAdaptadorSchema = z
  .enum(['real', 'simulado', 'nao-configurado', 'erro'])
  .openapi('EstadoDoAdaptador');

export const AdaptadorSchema = z
  .object({
    porta: z.string(),
    adaptador: z.string(),
    estado: EstadoDoAdaptadorSchema,
    observacao: z.string().optional(),
    ultimaVerificacao: z
      .object({ em: z.iso.datetime(), ok: z.boolean(), detalhe: z.string() })
      .optional()
      .openapi({
        description: 'Ausente = nunca verificado. Configurado não é o mesmo que funcionando.',
      }),
  })
  .openapi('AdaptadorDoDebug');

export const SimulacoesSchema = z
  .object({ falhaNoEnvio: z.boolean(), transcricaoIndisponivel: z.boolean() })
  .openapi('SimulacoesDoDebug');

export const EstadoDoDebugSchema = z
  .object({
    adaptadores: z.array(AdaptadorSchema),
    simulacoes: SimulacoesSchema,
    painelUrl: z
      .string()
      .openapi({ description: 'Endereço do painel do intermediário, para abrir a ficha' }),
  })
  .openapi('EstadoDoDebug');

export const SimulacoesEntradaSchema = SimulacoesSchema.partial().openapi('SimulacoesEntrada');

export const EtapaDaExecucaoSchema = z
  .object({ nome: z.string(), duracaoMs: z.number(), ok: z.boolean(), erro: z.string().optional() })
  .openapi('EtapaDaExecucao');

export const ExecucaoSchema = z
  .object({
    correlacao: z.string(),
    descricao: z.string(),
    inicio: z.iso.datetime(),
    duracaoMs: z.number(),
    ok: z.boolean(),
    etapas: z.array(EtapaDaExecucaoSchema),
    erro: z.string().optional(),
    fichaId: z.string().optional(),
    acao: z.string().optional(),
  })
  .openapi('Execucao', {
    description: 'Sem argumentos das portas: nunca traz telefone, CPF ou falas.',
  });

export const FamiliaDoDebugSchema = z
  .object({
    fichaId: z.string(),
    nomeResponsavel: z.string(),
    telefone: z.string(),
    municipio: z.string(),
    etapa: z.string(),
  })
  .openapi('FamiliaDoDebug');

export const MensagemSimuladaEntradaSchema = z
  .object({
    telefone: z.string().openapi({ example: '5565999990001' }),
    nomePerfil: z.string().optional(),
    tipo: z.enum(['texto', 'audio']).default('texto'),
    texto: z
      .string()
      .min(1)
      .openapi({ description: 'No áudio simulado, é o que a transcrição devolveria' }),
  })
  .openapi('MensagemSimuladaEntrada');

export const MensagemDaConversaSchema = z.object({
  direcao: z.enum(['recebida', 'enviada']),
  texto: z.string(),
  em: z.iso.datetime(),
  correlacao: z.string().optional(),
});

export const ConversaSchema = z
  .object({
    telefone: z.string(),
    mensagens: z.array(MensagemDaConversaSchema),
    ficha: FichaDetalheSchema.nullable(),
  })
  .openapi('ConversaDoDebug');

export const CenarioSchema = z
  .enum([
    'primeiro-contato',
    'produtor-conhecido',
    'pedido-de-ajuda',
    'mudanca-do-proximo-documento',
  ])
  .openapi('CenarioDoDebug');

export const ResultadoDoDebugSchema = z
  .object({ execucoes: z.array(ExecucaoSchema), conversa: ConversaSchema })
  .openapi('ResultadoDoDebug');

export type EstadoDoDebugDto = z.infer<typeof EstadoDoDebugSchema>;
export type AdaptadorDoDebugDto = z.infer<typeof AdaptadorSchema>;
export type ExecucaoDto = z.infer<typeof ExecucaoSchema>;
export type FamiliaDoDebugDto = z.infer<typeof FamiliaDoDebugSchema>;
export type MensagemSimuladaEntradaDto = z.input<typeof MensagemSimuladaEntradaSchema>;
export type ConversaDto = z.infer<typeof ConversaSchema>;
export type CenarioDto = z.infer<typeof CenarioSchema>;
export type ResultadoDoDebugDto = z.infer<typeof ResultadoDoDebugSchema>;
export type SimulacoesDto = z.infer<typeof SimulacoesSchema>;

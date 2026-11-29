import { TAMANHO_MAXIMO_DO_MOTIVO } from './leads';
import { z } from './zod';

/** Cadastro das instituições que recebem leads e roteamento do lead (#27). */
export const TipoDeInstituicaoSchema = z
  .enum(['cooperativa-de-credito', 'banco', 'ater', 'sindicato', 'ong', 'orgao-publico'])
  .openapi('TipoDeInstituicao');

const apelidos = z.array(z.string().max(60)).max(20).openapi({
  description:
    'Como o agricultor costuma chamar (ex.: "Sicredi", "a cooperativa"). Cada um com 3 letras ou mais.',
});

export const IntermediarioCadastradoSchema = z
  .object({
    nome: z.string().max(120),
    apelidos: apelidos.default([]),
    usuarioId: z.string().min(1).optional().openapi({
      description:
        'Login da pessoa na instituição. Com ele, o lead que a cita já chega com ela como responsável.',
    }),
  })
  .openapi('IntermediarioCadastrado');

export const InstituicaoEntradaSchema = z
  .object({
    nome: z.string().max(120),
    tipo: TipoDeInstituicaoSchema,
    municipios: z.array(z.string().max(80)).max(142).openapi({
      description:
        'Municípios de Mato Grosso onde atende; acentos e maiúsculas não importam, a API devolve o nome oficial.',
    }),
    apelidos: apelidos.default([]),
    intermediarios: z.array(IntermediarioCadastradoSchema).max(50).default([]),
  })
  .openapi('InstituicaoEntrada');

export const MinhaInstituicaoSchema = z
  .object({
    id: z.string().openapi({ description: 'O mesmo id de instituição dos usuários' }),
    nome: z.string(),
    tipo: TipoDeInstituicaoSchema,
    municipios: z.array(z.string()),
    apelidos: z.array(z.string()),
    intermediarios: z.array(
      z.object({
        nome: z.string(),
        apelidos: z.array(z.string()),
        usuarioId: z.string().optional(),
      }),
    ),
    codigoDeConvite: z.string().openapi({
      description:
        'Código do QR de convite (PD-XXXX). Não muda quando o cadastro é alterado: o QR impresso continua valendo.',
    }),
    mensagemDeConvite: z.string().openapi({
      description:
        'Texto que o QR (link wa.me com `?text=`) deve pôr no WhatsApp do agricultor; já traz o código.',
    }),
    atualizadaEm: z.iso.datetime(),
  })
  .openapi('MinhaInstituicao');

export const ResumoDeInstituicaoSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    tipo: TipoDeInstituicaoSchema,
    municipios: z.array(z.string()),
  })
  .openapi('ResumoDeInstituicao');

export const ListaDeInstituicoesSchema = z
  .object({ itens: z.array(ResumoDeInstituicaoSchema) })
  .openapi('ListaDeInstituicoes');

export const ReencaminharLeadEntradaSchema = z
  .object({
    instituicaoId: z.string().min(1),
    observacao: z.string().max(TAMANHO_MAXIMO_DO_MOTIVO).optional().openapi({
      description:
        'Por que o lead vai para outra instituição; fica na linha do tempo, com CPF mascarado',
    }),
  })
  .openapi('ReencaminharLeadEntrada');

export type TipoDeInstituicaoDto = z.infer<typeof TipoDeInstituicaoSchema>;
export type InstituicaoEntradaDto = z.infer<typeof InstituicaoEntradaSchema>;
export type MinhaInstituicaoDto = z.infer<typeof MinhaInstituicaoSchema>;
export type ResumoDeInstituicaoDto = z.infer<typeof ResumoDeInstituicaoSchema>;
export type ListaDeInstituicoesDto = z.infer<typeof ListaDeInstituicoesSchema>;
export type ReencaminharLeadEntradaDto = z.infer<typeof ReencaminharLeadEntradaSchema>;

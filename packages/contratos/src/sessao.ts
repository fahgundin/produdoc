import { z } from './zod';

export const PapelSchema = z
  .enum(['intermediario', 'administrador-da-instituicao'])
  .openapi('Papel');

export const UsuarioSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    email: z.string(),
    instituicaoId: z.string(),
    papel: PapelSchema,
  })
  .openapi('Usuario');

export const EntrarEntradaSchema = z
  .object({
    email: z.string().openapi({ example: 'tecnica@cooperativa-exemplo.org' }),
    senha: z.string().min(1),
  })
  .openapi('EntrarEntrada');

export const SessaoSchema = z
  .object({
    token: z.string().openapi({ description: 'Enviar em `Authorization: Bearer <token>`' }),
    expiraEm: z.iso.datetime(),
    usuario: UsuarioSchema,
  })
  .openapi('Sessao');

export const AcessosDaFichaSchema = z
  .object({
    itens: z.array(
      z.object({
        usuarioId: z.string(),
        acao: z.enum(['visualizou', 'alterou']),
        em: z.iso.datetime(),
      }),
    ),
  })
  .openapi('AcessosDaFicha');

export type PapelDto = z.infer<typeof PapelSchema>;
export type UsuarioDto = z.infer<typeof UsuarioSchema>;
export type EntrarEntradaDto = z.infer<typeof EntrarEntradaSchema>;
export type SessaoDto = z.infer<typeof SessaoSchema>;
export type AcessosDaFichaDto = z.infer<typeof AcessosDaFichaSchema>;

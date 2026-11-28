import type { Ator, Entrar, IdentificarSessao } from '@produdoc/aplicacao';
import { EntrarEntradaSchema, type SessaoDto, type UsuarioDto } from '@produdoc/contratos';
import type { Usuario } from '@produdoc/dominio';
import type { FastifyInstance, FastifyRequest } from 'fastify';

declare module 'fastify' {
  interface FastifyRequest {
    /** Preenchido por `exigirSessao` nas rotas do painel. */
    ator: Ator | null;
    usuario: Usuario | null;
  }
}

const paraUsuario = (u: Usuario): UsuarioDto => ({
  id: u.id,
  nome: u.nome,
  email: u.email.valor,
  instituicaoId: u.instituicaoId,
  papel: u.papel,
});

/** Ator da requisição. Só existe dentro de um escopo protegido por `exigirSessao`. */
export function atorDe(req: FastifyRequest): Ator {
  if (!req.ator) throw new Error('Rota do painel registrada fora do escopo com sessão');
  return req.ator;
}

/** Rota pública de login. */
export function rotasDeSessao(app: FastifyInstance, deps: { entrar: Entrar }) {
  app.post('/sessoes', async (req, resposta) => {
    const { token, expiraEm, usuario } = await deps.entrar.executar(
      EntrarEntradaSchema.parse(req.body),
    );
    const corpo: SessaoDto = {
      token,
      expiraEm: expiraEm.toISOString(),
      usuario: paraUsuario(usuario),
    };
    return resposta.status(201).send(corpo);
  });
}

/**
 * Protege todas as rotas do escopo: lê `Authorization: Bearer <token>` e preenche `req.ator`.
 * Sem sessão válida → 401 SESSAO_INVALIDA (pelo tratador de erros).
 */
export function exigirSessao(escopo: FastifyInstance, identificar: IdentificarSessao) {
  escopo.decorateRequest('ator', null);
  escopo.decorateRequest('usuario', null);
  escopo.addHook('onRequest', async (req) => {
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    const { ator, usuario } = await identificar.executar(tipo === 'Bearer' ? token : undefined);
    req.ator = ator;
    req.usuario = usuario;
  });
  escopo.get('/sessoes/atual', async (req) => paraUsuario(req.usuario!));
}

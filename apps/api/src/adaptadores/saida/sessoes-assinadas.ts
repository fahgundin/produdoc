import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Relogio, Sessoes } from '@produdoc/aplicacao';

/**
 * Sessão sem estado: token = base64url({ sub, exp }) + "." + HMAC-SHA256.
 * Trocar o segredo invalida todas as sessões. Sem revogação individual no MVP
 * (desativar o usuário já derruba a sessão, porque IdentificarSessao confere `ativo`).
 */
export class SessoesAssinadas implements Sessoes {
  constructor(
    private readonly segredo: string,
    private readonly relogio: Relogio,
    private readonly duracaoMs = 8 * 60 * 60 * 1000,
  ) {
    if (segredo.length < 32) throw new Error('SESSAO_SEGREDO precisa ter ao menos 32 caracteres');
  }

  async emitir(usuarioId: string) {
    const expiraEm = new Date(this.relogio.agora().getTime() + this.duracaoMs);
    const corpo = Buffer.from(JSON.stringify({ sub: usuarioId, exp: expiraEm.getTime() })).toString(
      'base64url',
    );
    return { token: `${corpo}.${this.assinar(corpo)}`, expiraEm };
  }

  async validar(token: string) {
    const [corpo, assinatura] = token.split('.');
    if (!corpo || !assinatura) return undefined;
    const esperada = Buffer.from(this.assinar(corpo));
    const recebida = Buffer.from(assinatura);
    if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida))
      return undefined;
    try {
      const { sub, exp } = JSON.parse(Buffer.from(corpo, 'base64url').toString()) as {
        sub?: unknown;
        exp?: unknown;
      };
      if (typeof sub !== 'string' || typeof exp !== 'number') return undefined;
      return exp > this.relogio.agora().getTime() ? sub : undefined;
    } catch {
      return undefined;
    }
  }

  private assinar(corpo: string) {
    return createHmac('sha256', this.segredo).update(corpo).digest('base64url');
  }
}

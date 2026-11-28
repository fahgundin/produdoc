import { randomUUID } from 'node:crypto';
import type { GeradorDeId, Relogio } from '@produdoc/aplicacao';

export class RelogioDoSistema implements Relogio {
  agora(): Date {
    return new Date();
  }
}

export class GeradorDeUuid implements GeradorDeId {
  novo(): string {
    return randomUUID();
  }
}

/**
 * Repositório em memória (dados se perdem ao reiniciar). Adequado para o MVP/demonstração.
 * Persistência real (PostgreSQL) entra como novo adaptador que implementa RepositorioDeFichas.
 */
export { RepositorioDeFichasEmMemoria } from '@produdoc/aplicacao/testes';

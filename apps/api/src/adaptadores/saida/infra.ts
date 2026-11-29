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
 * Repositórios e trilha em memória (dados se perdem ao reiniciar). Adequados para o MVP/demonstração.
 * Persistência real (PostgreSQL, #15) entra como novos adaptadores das mesmas portas.
 */
export {
  RepositorioDeFichasEmMemoria,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUnidadesEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
export { RegistroDeTranscricoesEmMemoria } from '@produdoc/aplicacao/testes';
export { CaixaDeEntradaEmMemoria, CaixaDeSaidaEmMemoria } from '@produdoc/aplicacao/testes';

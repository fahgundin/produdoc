import type { ConsentimentoDeConsulta } from '@produdoc/aplicacao';

/**
 * Enquanto o registro de consentimento (#9) não existe, nenhuma ficha tem consentimento:
 * a checagem automática fica bloqueada e só a acionada pelo intermediário funciona.
 */
export class SemConsentimentoRegistrado implements ConsentimentoDeConsulta {
  async registrado(): Promise<boolean> {
    return false;
  }
}

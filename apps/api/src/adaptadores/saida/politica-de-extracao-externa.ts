import type { PoliticaDeExtracaoExterna } from '@produdoc/aplicacao';
import type { FichaFamilia } from '@produdoc/dominio';
import { ehFichaFicticia } from '../../dados-ficticios';

/**
 * Até o consentimento registrado (#9), a fala de uma ficha só pode ir a um provedor externo se a ficha
 * for fictícia, pela definição única de `dados-ficticios.ts` (a mesma da checagem de embargo).
 * Quando a #9 entrar, a política passa a exigir também o consentimento da ficha.
 */
export class PoliticaDeExtracaoExternaDeDemonstracao implements PoliticaDeExtracaoExterna {
  permite(ficha: FichaFamilia): boolean {
    return ehFichaFicticia(ficha);
  }
}

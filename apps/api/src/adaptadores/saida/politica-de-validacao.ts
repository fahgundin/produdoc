import type { PoliticaDeProvedorDeValidacao } from '@produdoc/aplicacao';
import type { FichaFamilia } from '@produdoc/dominio';
import { ehFichaFicticia } from '../../dados-ficticios';

/**
 * Quando o validador pode mandar a ficha a um provedor de IA (decisão do dono, #26): só ficha
 * fictícia, pela definição única de `dados-ficticios.ts`, até existir o consentimento (#9). Quando a
 * #9 entrar, a política passa a exigir também o consentimento da ficha.
 */
export class PoliticaDeValidacaoDeDemonstracao implements PoliticaDeProvedorDeValidacao {
  provedorExternoPermitido(ficha: FichaFamilia): boolean {
    return ehFichaFicticia(ficha);
  }
}

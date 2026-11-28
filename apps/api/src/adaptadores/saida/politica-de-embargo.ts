import { ErroDeAplicacao, type PoliticaDeChecagemDeEmbargo } from '@produdoc/aplicacao';
import type { FichaFamilia } from '@produdoc/dominio';
import { ehFichaFicticia } from '../../dados-ficticios';

/**
 * Quando a checagem de embargo pode rodar (decisão do dono, #45): desligada por padrão, até a #9
 * (consentimento do agricultor). Ligada (`EMBARGOS_CHECAGEM=sim`) é só para demonstração e só aceita
 * ficha fictícia, pela definição única de `dados-ficticios.ts`. Quando a #9 entrar, a checagem passa a
 * exigir também o consentimento (DECISOES.md).
 */
export class PoliticaDeEmbargoDeDemonstracao implements PoliticaDeChecagemDeEmbargo {
  constructor(private readonly ligada: boolean) {}

  exigirLigada(): void {
    if (!this.ligada) {
      throw new ErroDeAplicacao(
        'CHECAGEM_DE_EMBARGO_DESLIGADA',
        'A checagem de embargo está desligada até o registro de consentimento da família (#9). Para demonstração, ligue EMBARGOS_CHECAGEM=sim.',
      );
    }
  }

  exigirPermitida(ficha: FichaFamilia): void {
    if (!ehFichaFicticia(ficha)) {
      throw new ErroDeAplicacao(
        'CHECAGEM_SO_FICHA_FICTICIA',
        'Enquanto o consentimento (#9) não existe, a checagem de embargo só vale para fichas fictícias de demonstração.',
      );
    }
  }
}

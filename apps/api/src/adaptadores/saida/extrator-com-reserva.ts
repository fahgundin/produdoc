import type { ExtratorDeDados, ResultadoDaExtracao } from '@produdoc/aplicacao';
import type { NomeDoCampo } from '@produdoc/dominio';

/**
 * Tenta o extrator principal (modelo de linguagem) e, se ele falhar (rede, recusa, teto de custo),
 * cai no extrator por regras: o relato do agricultor nunca fica sem leitura por causa do provedor.
 */
export class ExtratorComReserva implements ExtratorDeDados {
  constructor(
    private readonly principal: ExtratorDeDados,
    private readonly reserva: ExtratorDeDados,
    private readonly aoFalhar: (erro: unknown) => void = () => undefined,
  ) {}

  async extrair(
    transcricao: string,
    camposVazios: readonly NomeDoCampo[],
    perguntado?: NomeDoCampo,
  ): Promise<ResultadoDaExtracao> {
    try {
      return await this.principal.extrair(transcricao, camposVazios, perguntado);
    } catch (erro) {
      this.aoFalhar(erro);
      return this.reserva.extrair(transcricao, camposVazios, perguntado);
    }
  }
}

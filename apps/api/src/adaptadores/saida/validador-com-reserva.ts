import type {
  EntradaDoValidador,
  ResultadoDoValidador,
  ValidadorDeCadastro,
} from '@produdoc/aplicacao';

/**
 * Tenta o validador principal (modelo de linguagem) e, se ele falhar (rede, recusa, teto de custo,
 * política que não permite o provedor), cai no validador por regras: o lead nunca fica sem laudo por
 * causa do provedor.
 */
export class ValidadorComReserva implements ValidadorDeCadastro {
  constructor(
    private readonly principal: ValidadorDeCadastro,
    private readonly reserva: ValidadorDeCadastro,
    private readonly aoFalhar: (erro: unknown) => void = () => undefined,
  ) {}

  async validar(entrada: EntradaDoValidador): Promise<ResultadoDoValidador> {
    // Sem permissão, nem tenta o provedor: as regras respondem, sem rede e sem registrar falha.
    if (!entrada.podeUsarProvedorExterno) return this.reserva.validar(entrada);
    try {
      return await this.principal.validar(entrada);
    } catch (erro) {
      this.aoFalhar(erro);
      return this.reserva.validar(entrada);
    }
  }
}

import { ErroDeDominio } from './erro-de-dominio';

/** CPF válido (dígitos verificadores conferidos), guardado só com números. */
export class Cpf {
  private constructor(readonly valor: string) {}

  static criar(entrada: string): Cpf {
    const digitos = entrada.replace(/\D/g, '');
    if (!Cpf.valido(digitos)) {
      throw new ErroDeDominio('CPF_INVALIDO', 'CPF inválido');
    }
    return new Cpf(digitos);
  }

  /** Formato para exibição: 000.000.000-00 */
  formatado(): string {
    return this.valor.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  }

  /** Formato mascarado para telas e logs: ***.456.789-** */
  mascarado(): string {
    return `***.${this.valor.slice(3, 6)}.${this.valor.slice(6, 9)}-**`;
  }

  /**
   * Esconde CPF digitado em texto livre (mensagem do agricultor, resposta do intermediário).
   * Pega qualquer sequência de 11 dígitos, com ou sem pontos, traço ou espaços, sem conferir os
   * dígitos verificadores: um CPF digitado errado também é dado pessoal. Efeito colateral aceito:
   * telefone com DDD (11 dígitos) também fica mascarado.
   */
  static mascararEmTexto(texto: string): string {
    return texto.replace(
      /(?<!\d)(\d{3})[.\s]?(\d{3})[.\s]?(\d{3})[-.\s]?(\d{2})(?!\d)/g,
      (...g: string[]) => `***.${g[2]}.${g[3]}-**`,
    );
  }

  private static valido(d: string): boolean {
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    const digito = (base: string, pesoInicial: number) => {
      const soma = [...base].reduce((acc, c, i) => acc + Number(c) * (pesoInicial - i), 0);
      const resto = (soma * 10) % 11;
      return resto === 10 ? 0 : resto;
    };
    return (
      digito(d.slice(0, 9), 10) === Number(d[9]) && digito(d.slice(0, 10), 11) === Number(d[10])
    );
  }
}

import { ErroDeDominio } from './erro-de-dominio';

/**
 * Telefone celular brasileiro: 55 + DDD + número, sem o "+".
 * O número pode vir com ou sem o nono dígito (o WhatsApp ainda identifica muitos celulares sem ele).
 * `valor` mantém a forma recebida, que é para onde se responde; `formas` serve para reconhecer o mesmo número.
 */
export class Telefone {
  private constructor(readonly valor: string) {}

  static criar(entrada: string): Telefone {
    let digitos = entrada.replace(/\D/g, '');
    if (digitos.length === 10 || digitos.length === 11) digitos = `55${digitos}`;
    // Sem o nono dígito, celular começa com 6 a 9; de 2 a 5 é telefone fixo.
    if (!/^55[1-9]{2}(9\d{8}|[6-9]\d{7})$/.test(digitos)) {
      throw new ErroDeDominio('TELEFONE_INVALIDO', 'Telefone celular inválido');
    }
    return new Telefone(digitos);
  }

  /** Formas a procurar numa busca; texto que não é celular só casa com ele mesmo. */
  static formasDe(entrada: string): string[] {
    try {
      return Telefone.criar(entrada).formas;
    } catch {
      return [entrada];
    }
  }

  /** Formas equivalentes do mesmo número: primeiro com o nono dígito, depois sem. */
  get formas(): string[] {
    const prefixo = this.valor.slice(0, 4);
    const resto = this.valor.slice(4);
    if (resto.length === 8) return [`${prefixo}9${resto}`, this.valor];
    return /^9[6-9]/.test(resto) ? [this.valor, `${prefixo}${resto.slice(1)}`] : [this.valor];
  }
}

import { ErroDeDominio } from './erro-de-dominio';

/** Telefone celular brasileiro em formato E.164 sem o "+": 55 + DDD + 9 dígitos. */
export class Telefone {
  private constructor(readonly valor: string) {}

  static criar(entrada: string): Telefone {
    let digitos = entrada.replace(/\D/g, '');
    if (digitos.length === 11) digitos = `55${digitos}`;
    if (!/^55[1-9]{2}9\d{8}$/.test(digitos)) {
      throw new ErroDeDominio('TELEFONE_INVALIDO', 'Telefone celular inválido');
    }
    return new Telefone(digitos);
  }
}

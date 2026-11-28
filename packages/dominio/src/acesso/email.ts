import { ErroDeDominio } from '../compartilhado/erro-de-dominio';

/** E-mail de login, normalizado (minúsculas, sem espaços). */
export class Email {
  private constructor(readonly valor: string) {}

  static criar(entrada: string): Email {
    const valor = entrada.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) {
      throw new ErroDeDominio('EMAIL_INVALIDO', 'E-mail inválido');
    }
    return new Email(valor);
  }
}

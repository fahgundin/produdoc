/**
 * Erro lançado quando uma regra de negócio é violada.
 * O `codigo` é estável e faz parte do contrato com os adaptadores (vira resposta HTTP, mensagem etc.).
 */
export class ErroDeDominio extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDeDominio';
  }
}

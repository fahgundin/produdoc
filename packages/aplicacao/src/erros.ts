/** Erro de aplicação: o caso de uso não pôde ser executado (recurso inexistente, conflito...). */
export class ErroDeAplicacao extends Error {
  constructor(
    readonly codigo: 'FICHA_NAO_ENCONTRADA' | 'TELEFONE_JA_CADASTRADO',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDeAplicacao';
  }
}

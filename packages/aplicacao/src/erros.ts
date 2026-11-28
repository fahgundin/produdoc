export type CodigoDeErroDeAplicacao =
  | 'FICHA_NAO_ENCONTRADA'
  | 'TELEFONE_JA_CADASTRADO'
  | 'CREDENCIAIS_INVALIDAS'
  | 'SESSAO_INVALIDA'
  | 'ACESSO_NEGADO'
  | 'INTERMEDIARIO_INVALIDO'
  | 'CPF_NAO_INFORMADO'
  | 'CONSENTIMENTO_AUSENTE'
  | 'BASE_DE_EMBARGOS_INDISPONIVEL'
  | 'CONSENTIMENTO_NAO_CONFIRMADO';

/** Erro de aplicação: o caso de uso não pôde ser executado (recurso inexistente, conflito, acesso...). */
export class ErroDeAplicacao extends Error {
  constructor(
    readonly codigo: CodigoDeErroDeAplicacao,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDeAplicacao';
  }
}

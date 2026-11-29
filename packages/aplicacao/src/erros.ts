export type CodigoDeErroDeAplicacao =
  | 'DADO_DESATUALIZADO'
  | 'AUDIO_INDISPONIVEL'
  | 'PREVISAO_DESATUALIZADA'
  | 'FICHA_NAO_ENCONTRADA'
  | 'TELEFONE_JA_CADASTRADO'
  | 'CREDENCIAIS_INVALIDAS'
  | 'SESSAO_INVALIDA'
  | 'ACESSO_NEGADO'
  | 'INTERMEDIARIO_INVALIDO'
  | 'ACOES_EXIGEM_INSTITUICAO'
  | 'CPF_NAO_INFORMADO'
  | 'CONSENTIMENTO_AUSENTE'
  | 'BASE_DE_EMBARGOS_INDISPONIVEL'
  | 'BASE_DE_EMBARGOS_DESATUALIZADA'
  | 'CHECAGEM_DE_EMBARGO_DESLIGADA'
  | 'CHECAGEM_SO_FICHA_FICTICIA'
  | 'CONSENTIMENTO_NAO_CONFIRMADO'
  | 'BOAS_VINDAS_NAO_PERMITIDA'
  | 'BOAS_VINDAS_JA_ENVIADAS'
  | 'REQUISITO_NAO_ENCONTRADO'
  | 'MODELO_NAO_ENCONTRADO'
  | 'ORIENTACAO_NAO_ENCONTRADA'
  | 'VERSAO_NAO_ENCONTRADA'
  | 'UNIDADE_NAO_ENCONTRADA'
  | 'INSTITUICAO_NAO_CADASTRADA';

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

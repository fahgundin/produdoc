import type { FichaFamilia } from '@produdoc/dominio';

/** Um termo de embargo ativo encontrado na base aberta do Ibama. Sem nome do autuado, de propósito. */
export interface TermoDeEmbargo {
  /** Número do termo, como o Ibama publica (ex.: `569404-E`). */
  numero: string;
  /** Data do embargo (`AAAA-MM-DD`), quando a base traz uma data legível. */
  data?: string;
  uf?: string;
  municipio?: string;
}

export interface ResultadoDaConsultaDeEmbargos {
  /** Data (`AAAA-MM-DD`) da publicação da base consultada: a checagem vale até essa data. */
  dataDaBase: string;
  /** Só termos ativos (não cancelados nem desembargados). Vazio = sem embargo na base. */
  termos: TermoDeEmbargo[];
}

/**
 * Porta de saída: embargos do Ibama de um CPF.
 *
 * Garante:
 * - consulta uma base já carregada (carga periódica), nunca a rede a cada chamada;
 * - `termos` traz só embargos ativos do CPF informado (11 dígitos), em ordem estável;
 * - `dataDaBase` é a data da base usada, para registrar junto ao resultado;
 * - base com data inválida ou no futuro conta como não carregada (nunca é "recente");
 * - base não carregada: lança `ErroDeAplicacao('BASE_DE_EMBARGOS_INDISPONIVEL')`. Nunca devolve
 *   "sem embargo" por falta de dados.
 */
export interface ConsultaDeEmbargos {
  consultarPorCpf(cpf: string): Promise<ResultadoDaConsultaDeEmbargos>;
}

/**
 * Porta de saída: a família consentiu com a consulta automática de cadastros oficiais?
 * O registro de consentimento vem da #9 (LGPD). Até lá o adaptador responde sempre `false`.
 */
export interface ConsentimentoDeConsulta {
  registrado(fichaId: string): Promise<boolean>;
}

/**
 * Porta de saída (consultada pelo caso de uso) da regra de quando a checagem de embargo pode rodar (decisão do dono em #45: desligada
 * até o consentimento da #9; ligada só para demonstração, só com ficha fictícia).
 *
 * Garante:
 * - `exigirLigada` lança `ErroDeAplicacao('CHECAGEM_DE_EMBARGO_DESLIGADA')` se a checagem estiver desligada;
 * - `exigirPermitida` lança `ErroDeAplicacao('CHECAGEM_SO_FICHA_FICTICIA')` se a ficha não puder ser checada;
 * - nenhuma das duas consulta a base nem grava nada.
 */
export interface PoliticaDeChecagemDeEmbargo {
  exigirLigada(): void;
  exigirPermitida(ficha: FichaFamilia): void;
}

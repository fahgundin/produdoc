import { ErroDeDominio } from '../compartilhado/erro-de-dominio';

/** Camadas de documentos do MVP (ver PROJETO.md): 1 pessoais, 2 enquadramento, 3 terra, 4 ambiental. */
export const CAMADAS = [1, 2, 3, 4] as const;
export type Camada = (typeof CAMADAS)[number];

export const falhar = (codigo: string, mensagem: string): never => {
  throw new ErroDeDominio(codigo, mensagem);
};

export const textoObrigatorio = (valor: string, codigo: string, mensagem: string): string =>
  valor.trim() || falhar(codigo, mensagem);

export const camadaValida = (valor: number): Camada =>
  (CAMADAS as readonly number[]).includes(valor)
    ? (valor as Camada)
    : falhar('CAMADA_INVALIDA', 'Camada deve ser de 1 a 4');

const LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

/** Toda exigência cita a norma ou a documentação em que se apoia (fricção 10 da pesquisa). */
export const linkDeReferencia = (valor: string | undefined): string => {
  const link = valor?.trim();
  if (!link) {
    return falhar(
      'LINK_DE_REFERENCIA_OBRIGATORIO',
      'Informe o link da norma ou da documentação de referência',
    );
  }
  return LINK.test(link)
    ? link
    : falhar(
        'LINK_DE_REFERENCIA_INVALIDO',
        'O link de referência deve começar com http:// ou https://',
      );
};

export const validadeEmDias = (valor: number): number =>
  Number.isInteger(valor) && valor > 0
    ? valor
    : falhar('VALIDADE_INVALIDA', 'Validade deve ser um número inteiro de dias maior que zero');

export const orgaoEmissor = (valor: string): string =>
  textoObrigatorio(valor, 'ORGAO_EMISSOR_VAZIO', 'Órgão emissor não pode ser vazio');

/** Campo opcional numa alteração: `undefined` mantém o valor atual, `null` apaga, outro valor substitui. */
export const comOpcional = <T>(atual: T | undefined, novo: T | null | undefined): T | undefined =>
  novo === undefined ? atual : (novo ?? undefined);

const LINHA = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Linha de crédito pretendida: identificador em kebab-case, ex.: `pronaf-custeio`. */
export const normalizarLinhaDeCredito = (valor: string): string => {
  const linha = valor.trim().toLowerCase();
  return LINHA.test(linha)
    ? linha
    : falhar(
        'LINHA_DE_CREDITO_INVALIDA',
        'Linha de crédito deve ser um identificador como pronaf-custeio',
      );
};

/** Cópia do objeto sem as chaves informadas. */
export const omitir = <T extends object, K extends keyof T>(
  objeto: T,
  ...chaves: K[]
): Omit<T, K> =>
  Object.fromEntries(
    Object.entries(objeto).filter(([chave]) => !(chaves as string[]).includes(chave)),
  ) as Omit<T, K>;

import { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { municipioDeMT, normalizarFala } from '../ficha/municipios-de-mt';

/** Tipos de instituição que atendem o agricultor (#27). */
export const TIPOS_DE_INSTITUICAO = [
  'cooperativa-de-credito',
  'banco',
  'ater',
  'sindicato',
  'ong',
  'orgao-publico',
] as const;
export type TipoDeInstituicao = (typeof TIPOS_DE_INSTITUICAO)[number];

export const TAMANHOS_MAXIMOS_DA_INSTITUICAO = {
  nome: 120,
  apelido: 60,
  apelidos: 20,
  intermediarios: 50,
} as const;

/** Menos que isso, um apelido casaria com pedaços de palavras comuns da fala. */
const TAMANHO_MINIMO_DO_APELIDO = 3;

/**
 * Pessoa da instituição que o agricultor pode citar ("o técnico da Empaer é o Fulano").
 * `usuarioId` liga a pessoa ao login dela: com ele, o lead citado já chega com responsável.
 */
export interface IntermediarioCadastrado {
  nome: string;
  apelidos: string[];
  usuarioId?: string;
}

export interface DadosDaInstituicao {
  nome: string;
  tipo: TipoDeInstituicao;
  /** Municípios de MT onde a instituição atende; escritos de qualquer jeito, guardados no nome oficial. */
  municipios: string[];
  /** Como o agricultor costuma chamar a instituição ("Sicredi", "a cooperativa"). */
  apelidos: string[];
  intermediarios: IntermediarioCadastrado[];
}

export interface FotoDaInstituicao extends DadosDaInstituicao {
  /** O mesmo id de instituição dos usuários (`Usuario.instituicaoId`). */
  id: string;
  codigoDeConvite: string;
  criadaEm: Date;
  atualizadaEm: Date;
}

const falha = (codigo: string, mensagem: string): never => {
  throw new ErroDeDominio(codigo, mensagem);
};

/** Código impresso no QR da instituição: `PD-` e de 4 a 10 letras ou números. */
const FORMATO_DO_CODIGO = /^PD-[A-Z0-9]{4,10}$/;
/** O mesmo formato dentro de uma mensagem ("Quero me cadastrar. Código PD-7K2Q9X"). */
const CODIGO_NA_FALA = /\bPD-?([A-Z0-9]{4,10})\b/i;

/** Monta o código de convite a partir de um id aleatório (letras e números, 6 últimos). */
export function codigoDeConviteDe(aleatorio: string): string {
  const base = aleatorio.replace(/[^a-z0-9]/gi, '').toUpperCase();
  const codigo = `PD-${base.slice(-6).padStart(4, '0')}`;
  return FORMATO_DO_CODIGO.test(codigo)
    ? codigo
    : falha('CODIGO_INVALIDO', 'Não foi possível gerar o código de convite');
}

/** O código de convite que a mensagem traz, já no formato guardado, ou `undefined`. */
export function codigoDeConviteNaFala(texto: string): string | undefined {
  const m = CODIGO_NA_FALA.exec(texto);
  return m ? `PD-${m[1]!.toUpperCase()}` : undefined;
}

const nome = (valor: string, codigo = 'NOME_INVALIDO') => {
  const limpo = valor.trim().replace(/\s+/g, ' ');
  if (limpo.length < 2 || limpo.length > TAMANHOS_MAXIMOS_DA_INSTITUICAO.nome) {
    falha(codigo, `Nome deve ter de 2 a ${TAMANHOS_MAXIMOS_DA_INSTITUICAO.nome} caracteres`);
  }
  return limpo;
};

const apelidos = (valores: readonly string[]) => {
  if (valores.length > TAMANHOS_MAXIMOS_DA_INSTITUICAO.apelidos) {
    falha('APELIDOS_DEMAIS', `No máximo ${TAMANHOS_MAXIMOS_DA_INSTITUICAO.apelidos} apelidos`);
  }
  const vistos = new Set<string>();
  const limpos: string[] = [];
  for (const v of valores) {
    const limpo = v.trim().replace(/\s+/g, ' ');
    if (
      normalizarFala(limpo).replace(/[^a-z0-9]/g, '').length < TAMANHO_MINIMO_DO_APELIDO ||
      limpo.length > TAMANHOS_MAXIMOS_DA_INSTITUICAO.apelido
    ) {
      falha(
        'APELIDO_INVALIDO',
        `Apelido deve ter de ${TAMANHO_MINIMO_DO_APELIDO} a ${TAMANHOS_MAXIMOS_DA_INSTITUICAO.apelido} caracteres`,
      );
    }
    const chave = normalizarFala(limpo);
    if (!vistos.has(chave)) limpos.push(limpo);
    vistos.add(chave);
  }
  return limpos;
};

const municipios = (valores: readonly string[]) => {
  const oficiais = valores.map(
    (m) =>
      municipioDeMT(m) ?? falha('MUNICIPIO_INVALIDO', `Município fora de Mato Grosso: ${m.trim()}`),
  );
  return [...new Set(oficiais)];
};

const intermediarios = (valores: readonly IntermediarioCadastrado[]) => {
  if (valores.length > TAMANHOS_MAXIMOS_DA_INSTITUICAO.intermediarios) {
    falha(
      'INTERMEDIARIOS_DEMAIS',
      `No máximo ${TAMANHOS_MAXIMOS_DA_INSTITUICAO.intermediarios} pessoas por instituição`,
    );
  }
  return valores.map((i) => {
    const usuarioId = i.usuarioId?.trim();
    return {
      nome: nome(i.nome, 'NOME_DO_INTERMEDIARIO_INVALIDO'),
      apelidos: apelidos(i.apelidos),
      ...(usuarioId ? { usuarioId } : {}),
    };
  });
};

const TIPO = (tipo: TipoDeInstituicao) =>
  TIPOS_DE_INSTITUICAO.includes(tipo)
    ? tipo
    : falha('TIPO_INVALIDO', 'Tipo de instituição inválido');

const copiar = (d: DadosDaInstituicao): DadosDaInstituicao => ({
  nome: d.nome,
  tipo: d.tipo,
  municipios: [...d.municipios],
  apelidos: [...d.apelidos],
  intermediarios: d.intermediarios.map((i) => ({ ...i, apelidos: [...i.apelidos] })),
});

/**
 * Cadastro simples da instituição para o roteamento do lead (#27): nome, tipo, municípios de atuação,
 * apelidos e as pessoas que o agricultor pode citar, com o código de convite do QR impresso.
 * O código não muda quando o cadastro é alterado: o QR impresso continua valendo.
 */
export class Instituicao {
  private constructor(
    readonly id: string,
    private _dados: DadosDaInstituicao,
    readonly codigoDeConvite: string,
    readonly criadaEm: Date,
    private _atualizadaEm: Date,
  ) {}

  private static validar(d: DadosDaInstituicao): DadosDaInstituicao {
    return {
      nome: nome(d.nome),
      tipo: TIPO(d.tipo),
      municipios: municipios(d.municipios),
      apelidos: apelidos(d.apelidos),
      intermediarios: intermediarios(d.intermediarios),
    };
  }

  static criar(id: string, dados: DadosDaInstituicao, codigoDeConvite: string, agora: Date) {
    const limpo = id.trim() || falha('INSTITUICAO_OBRIGATORIA', 'Informe a instituição');
    if (!FORMATO_DO_CODIGO.test(codigoDeConvite)) {
      falha('CODIGO_INVALIDO', 'Código de convite fora do formato PD-XXXX');
    }
    return new Instituicao(limpo, Instituicao.validar(dados), codigoDeConvite, agora, agora);
  }

  static restaurar(f: FotoDaInstituicao): Instituicao {
    return new Instituicao(f.id, copiar(f), f.codigoDeConvite, f.criadaEm, f.atualizadaEm);
  }

  get nome(): string {
    return this._dados.nome;
  }
  get tipo(): TipoDeInstituicao {
    return this._dados.tipo;
  }
  get municipios(): readonly string[] {
    return this._dados.municipios;
  }
  get apelidos(): readonly string[] {
    return this._dados.apelidos;
  }
  get intermediarios(): readonly IntermediarioCadastrado[] {
    return this._dados.intermediarios;
  }
  get atualizadaEm(): Date {
    return this._atualizadaEm;
  }

  atendeEm(municipio: string): boolean {
    const oficial = municipioDeMT(municipio);
    return !!oficial && this._dados.municipios.includes(oficial);
  }

  alterar(dados: DadosDaInstituicao, agora: Date): void {
    this._dados = Instituicao.validar(dados);
    this._atualizadaEm = agora;
  }

  foto(): FotoDaInstituicao {
    return {
      id: this.id,
      ...copiar(this._dados),
      codigoDeConvite: this.codigoDeConvite,
      criadaEm: this.criadaEm,
      atualizadaEm: this._atualizadaEm,
    };
  }
}

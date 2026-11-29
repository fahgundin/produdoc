import { Cpf } from '../compartilhado/cpf';
import { ErroDeDominio } from '../compartilhado/erro-de-dominio';
import { normalizarLinhaDeCredito } from '../checklist/validacoes';

/** De onde veio o dado. Só o intermediário tem origem que já nasce conferida. */
export const ORIGENS_DO_DADO = ['audio', 'texto', 'foto', 'intermediario'] as const;
export type OrigemDoDado = (typeof ORIGENS_DO_DADO)[number];

export const CONFIRMACOES = [
  'rascunho',
  'confirmado-pelo-agricultor',
  'confirmado-pelo-intermediario',
] as const;
export type Confirmacao = (typeof CONFIRMACOES)[number];

export type QuemConfirma = 'agricultor' | 'intermediario';

export const TIPOS_DE_POSSE = [
  'propria',
  'arrendada',
  'parceria',
  'comodato',
  'posse',
  'assentamento',
] as const;
export type TipoDePosse = (typeof TIPOS_DE_POSSE)[number];

export const ATIVIDADES_PRODUTIVAS = [
  'lavoura-temporaria',
  'lavoura-permanente',
  'horticultura',
  'fruticultura',
  'pecuaria-de-leite',
  'pecuaria-de-corte',
  'avicultura',
  'suinocultura',
  'piscicultura',
  'apicultura',
  'extrativismo',
  'agroindustria',
  'outra',
] as const;
export type AtividadeProdutiva = (typeof ATIVIDADES_PRODUTIVAS)[number];

export const PARENTESCOS = [
  'responsavel',
  'conjuge',
  'filho-ou-filha',
  'pai-ou-mae',
  'outro',
] as const;
export type Parentesco = (typeof PARENTESCOS)[number];

/** Membro da família como o domínio o guarda (CPF já validado). */
export interface MembroDaFamilia {
  readonly nome: string;
  readonly parentesco: Parentesco;
  readonly idade?: number;
  /** AAAA-MM-DD */
  readonly dataNascimento?: string;
  readonly cpf?: Cpf;
}

/** Membro como chega de fora (CPF em texto). Também é a forma persistida. */
export interface EntradaMembro {
  nome: string;
  parentesco: Parentesco;
  idade?: number;
  dataNascimento?: string;
  cpf?: string;
}

/** Valores de cada campo cadastral, já validados. */
export interface ValoresCadastrais {
  comunidade: string;
  areaHectares: number;
  tipoDePosse: TipoDePosse;
  atividades: AtividadeProdutiva[];
  rendaAnualEstimada: number;
  /** Linha de crédito pretendida, ex.: `pronaf-custeio`. Ajuda a escolher o modelo de checklist. */
  linhaDeCredito: string;
  /** O que a família disse que quer fazer com o crédito, nas palavras dela (#119). */
  objetivo: string;
  membros: MembroDaFamilia[];
}

/** O que se pode informar para cada campo (igual aos valores, com membros em forma de entrada). */
export type EntradaDoCampo = Omit<ValoresCadastrais, 'membros'> & { membros: EntradaMembro[] };

export type NomeDoCampo = keyof ValoresCadastrais;
export const NOMES_DOS_CAMPOS: readonly NomeDoCampo[] = [
  'comunidade',
  'areaHectares',
  'tipoDePosse',
  'atividades',
  'rendaAnualEstimada',
  'linhaDeCredito',
  'objetivo',
  'membros',
];

interface EvidenciaDeAudio {
  readonly transcricao: string;
  readonly referencia?: string;
}

interface Registro<V> {
  readonly evidenciaDeAudio?: EvidenciaDeAudio;
  readonly perguntarNovamente?: boolean;
  readonly valor: V;
  readonly origem: OrigemDoDado;
  readonly confirmacao: Confirmacao;
  readonly registradoEm: Date;
  readonly confirmadoEm?: Date;
  /**
   * Confiança baixa na extração (áudio/texto): o intermediário deve conferir. Ausente em dados
   * antigos, que valem como `false`. Sai quando o intermediário confirma ou corrige o campo.
   */
  readonly precisaRevisao?: boolean;
  /** O agricultor disse que está errado (#13): o campo volta a ser ouvido. */
  readonly contestado?: boolean;
}

/** Opções ao registrar um dado do agricultor. */
export interface OpcoesDoRegistro {
  evidenciaDeAudio?: EvidenciaDeAudio;
  precisaRevisao?: boolean;
}

export interface VersaoAnterior<V> extends Registro<V> {
  readonly substituidoEm: Date;
}

/** Um campo da ficha: valor atual, de onde veio, quem confirmou e o que havia antes. */
export interface CampoCadastral<V> extends Registro<V> {
  readonly historico: readonly VersaoAnterior<V>[];
}

type FotoDoCampo<C extends NomeDoCampo> = Omit<CampoCadastral<EntradaDoCampo[C]>, 'historico'> & {
  historico: VersaoAnterior<EntradaDoCampo[C]>[];
};
export type FotoDosDadosCadastrais = { [C in NomeDoCampo]?: FotoDoCampo<C> };

/** Armazenamento interno; o tipo exato de cada campo é garantido por `campo()` e `registrar()`. */
type Campos = Partial<Record<NomeDoCampo, CampoCadastral<unknown>>>;

const falha = (codigo: string, mensagem: string): never => {
  throw new ErroDeDominio(codigo, mensagem);
};

const texto = (v: string) => v.trim() || falha('TEXTO_VAZIO', 'Valor não pode ser vazio');

const membro = (m: EntradaMembro): MembroDaFamilia => {
  const nome = m.nome.trim();
  if (nome.length < 2) falha('NOME_INVALIDO', 'Nome do membro é obrigatório');
  if (!PARENTESCOS.includes(m.parentesco)) falha('PARENTESCO_INVALIDO', 'Parentesco inválido');
  if (m.idade !== undefined && !(Number.isInteger(m.idade) && m.idade >= 0 && m.idade <= 120)) {
    falha('IDADE_INVALIDA', 'Idade inválida');
  }
  if (
    m.dataNascimento !== undefined &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(m.dataNascimento) || Number.isNaN(Date.parse(m.dataNascimento)))
  ) {
    falha('DATA_INVALIDA', 'Data de nascimento deve ser AAAA-MM-DD');
  }
  return {
    nome,
    parentesco: m.parentesco,
    ...(m.idade !== undefined ? { idade: m.idade } : {}),
    ...(m.dataNascimento ? { dataNascimento: m.dataNascimento } : {}),
    ...(m.cpf ? { cpf: Cpf.criar(m.cpf) } : {}),
  };
};

/** Valida e normaliza cada campo. Toda regra de valor mora aqui. */
const NORMALIZAR: { [C in NomeDoCampo]: (v: EntradaDoCampo[C]) => ValoresCadastrais[C] } = {
  comunidade: texto,
  objetivo: texto,
  linhaDeCredito: normalizarLinhaDeCredito,
  areaHectares: (v) =>
    Number.isFinite(v) && v > 0 ? v : falha('AREA_INVALIDA', 'Área deve ser maior que zero'),
  rendaAnualEstimada: (v) =>
    Number.isFinite(v) && v >= 0 ? v : falha('RENDA_INVALIDA', 'Renda não pode ser negativa'),
  tipoDePosse: (v) =>
    TIPOS_DE_POSSE.includes(v) ? v : falha('TIPO_DE_POSSE_INVALIDO', 'Tipo de posse inválido'),
  atividades: (v) => {
    if (v.length === 0) falha('ATIVIDADES_VAZIAS', 'Informe ao menos uma atividade');
    for (const a of v) {
      if (!ATIVIDADES_PRODUTIVAS.includes(a))
        falha('ATIVIDADE_INVALIDA', `Atividade inválida: ${a}`);
    }
    return [...new Set(v)];
  },
  membros: (v) => {
    const membros = v.map(membro);
    if (membros.filter((m) => m.parentesco === 'responsavel').length > 1) {
      falha('MAIS_DE_UM_RESPONSAVEL', 'A família tem um só responsável');
    }
    return membros;
  },
};

/** Domínio → forma persistida/serializável (CPF volta a texto). */
const paraEntrada = <C extends NomeDoCampo>(campo: C, v: ValoresCadastrais[C]): EntradaDoCampo[C] =>
  (campo === 'membros'
    ? (v as MembroDaFamilia[]).map(({ cpf, ...resto }) => ({
        ...resto,
        ...(cpf ? { cpf: cpf.valor } : {}),
      }))
    : v) as EntradaDoCampo[C];

const NIVEL: Record<Confirmacao, number> = {
  rascunho: 0,
  'confirmado-pelo-agricultor': 1,
  'confirmado-pelo-intermediario': 2,
};

/**
 * Dados cadastrais da família e da propriedade.
 * Regras: dado que vem do agricultor (áudio, texto, foto) nasce rascunho; o do intermediário nasce
 * conferido; fala do agricultor não sobrescreve dado conferido pelo intermediário; toda correção
 * guarda a versão anterior.
 */
export class DadosCadastrais {
  private constructor(private readonly campos: Campos) {}

  static vazio(): DadosCadastrais {
    return new DadosCadastrais({});
  }

  static restaurar(foto: FotoDosDadosCadastrais): DadosCadastrais {
    const campos: Campos = {};
    for (const nome of NOMES_DOS_CAMPOS) {
      const f = foto[nome];
      if (f) DadosCadastrais.restaurarCampo(campos, nome, f);
    }
    return new DadosCadastrais(campos);
  }

  private static restaurarCampo<C extends NomeDoCampo>(campos: Campos, nome: C, f: FotoDoCampo<C>) {
    const normalizar = NORMALIZAR[nome];
    campos[nome] = {
      ...f,
      valor: normalizar(f.valor),
      historico: f.historico.map((h) => ({ ...h, valor: normalizar(h.valor) })),
    };
  }

  campo<C extends NomeDoCampo>(nome: C): CampoCadastral<ValoresCadastrais[C]> | undefined {
    return this.campos[nome] as CampoCadastral<ValoresCadastrais[C]> | undefined;
  }

  preenchidos(): NomeDoCampo[] {
    return NOMES_DOS_CAMPOS.filter((n) => this.campos[n]);
  }

  /** Ainda falta ouvir: nunca foi dito, ou o agricultor disse que o que há está errado. */
  emAberto(nome: NomeDoCampo): boolean {
    const atual = this.campos[nome];
    return !atual || atual.contestado === true;
  }

  /** O agricultor disse que está errado. O que o intermediário conferiu não é reaberto por isso. */
  contestar(nome: NomeDoCampo): void {
    const atual = this.campos[nome];
    if (!atual || atual.confirmacao === 'confirmado-pelo-intermediario') return;
    this.campos[nome] = {
      ...atual,
      confirmacao: 'rascunho',
      precisaRevisao: true,
      contestado: true,
    };
  }

  registrar<C extends NomeDoCampo>(
    nome: C,
    entrada: EntradaDoCampo[C],
    origem: OrigemDoDado,
    agora: Date,
    opcoes: OpcoesDoRegistro = {},
  ): void {
    const valor = NORMALIZAR[nome](entrada);
    const atual = this.campo(nome);
    const doIntermediario = origem === 'intermediario';

    if (atual?.confirmacao === 'confirmado-pelo-intermediario' && !doIntermediario) {
      falha(
        'CAMPO_CONFERIDO_PELO_INTERMEDIARIO',
        'Dado conferido pelo intermediário só pode ser alterado por ele',
      );
    }
    const igual =
      atual !== undefined &&
      JSON.stringify(paraEntrada(nome, atual.valor)) === JSON.stringify(paraEntrada(nome, valor));
    if (igual && !doIntermediario && !atual.contestado) return;

    const { historico = [], ...anterior } = atual ?? {};
    this.campos[nome] = {
      valor,
      origem,
      confirmacao: doIntermediario ? 'confirmado-pelo-intermediario' : 'rascunho',
      registradoEm: agora,
      ...(doIntermediario ? { confirmadoEm: agora } : {}),
      ...(!doIntermediario && opcoes.precisaRevisao ? { precisaRevisao: true } : {}),
      ...(origem === 'audio' && opcoes.evidenciaDeAudio
        ? { evidenciaDeAudio: opcoes.evidenciaDeAudio }
        : {}),
      historico:
        atual && !igual
          ? [
              ...historico,
              { ...(anterior as Registro<ValoresCadastrais[C]>), substituidoEm: agora },
            ]
          : historico,
    };
  }

  confirmar(nome: NomeDoCampo, por: QuemConfirma, agora: Date): void {
    const atual = this.campos[nome];
    if (!atual) return falha('CAMPO_VAZIO', 'Não há dado para confirmar');
    const nova: Confirmacao =
      por === 'intermediario' ? 'confirmado-pelo-intermediario' : 'confirmado-pelo-agricultor';
    const { perguntarNovamente, contestado, ...semMarca } = atual;
    void contestado;
    if (NIVEL[nova] <= NIVEL[atual.confirmacao] && !perguntarNovamente) return;
    this.campos[nome] = {
      ...semMarca,
      confirmacao: NIVEL[nova] >= NIVEL[atual.confirmacao] ? nova : atual.confirmacao,
      confirmadoEm: agora,
      ...(por === 'intermediario' ? { precisaRevisao: false } : {}),
    };
  }

  marcarParaPerguntar(nome: NomeDoCampo): void {
    const atual = this.campos[nome];
    if (!atual) return falha('CAMPO_VAZIO', 'Não há dado para revisar');
    this.campos[nome] = { ...atual, perguntarNovamente: true };
  }

  foto(): FotoDosDadosCadastrais {
    const foto: FotoDosDadosCadastrais = {};
    for (const nome of this.preenchidos()) this.fotografarCampo(foto, nome);
    return foto;
  }

  private fotografarCampo<C extends NomeDoCampo>(foto: FotoDosDadosCadastrais, nome: C) {
    const c = this.campo(nome)!;
    foto[nome] = {
      ...c,
      valor: paraEntrada(nome, c.valor),
      historico: c.historico.map((h) => ({ ...h, valor: paraEntrada(nome, h.valor) })),
    } as FotoDosDadosCadastrais[C];
  }
}

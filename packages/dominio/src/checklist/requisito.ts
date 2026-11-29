import {
  criarRegra,
  regrasAplicam,
  type PerfilDaFicha,
  type RegraDeAplicabilidade,
} from './regra-de-aplicabilidade';
import {
  camadaValida,
  comOpcional,
  falhar,
  linkDeReferencia,
  orgaoEmissor,
  textoObrigatorio,
  validadeEmDias,
  type Camada,
} from './validacoes';

export const SITUACOES_DO_REQUISITO = ['ativo', 'inativo'] as const;
export type SituacaoDoRequisito = (typeof SITUACOES_DO_REQUISITO)[number];

/** Conteúdo de um requisito: o que o intermediário cadastra e revisa. */
export interface DadosDoRequisito {
  /** Nome para o painel, ex.: "CPF". */
  nome: string;
  /** Como o agricultor lê, já com artigo, ex.: "o CPF". Texto curado (AGENTS.md, seção 1). */
  nomeSimples: string;
  descricao: string;
  camada: Camada;
  orgaoEmissor?: string;
  /** Norma ou documentação em que a exigência se apoia. Obrigatório. */
  linkDeReferencia: string;
  /** Validade do documento em dias, quando houver. */
  validadeEmDias?: number;
  /** Vazio = vale para toda ficha cujo modelo o inclui; senão, basta uma regra valer. */
  regras: readonly RegraDeAplicabilidade[];
}

export interface DadosNovoRequisito extends DadosDoRequisito {
  id: string;
  revisadoPor: string;
  agora: Date;
}

export interface FotoDoRequisito extends DadosDoRequisito {
  id: string;
  situacao: SituacaoDoRequisito;
  criadoEm: Date;
  revisadoEm: Date;
  revisadoPor: string;
}

/** Alterações aceitas numa revisão. `null` apaga um campo opcional. */
export interface RevisaoDoRequisito {
  nome?: string;
  nomeSimples?: string;
  descricao?: string;
  camada?: number;
  orgaoEmissor?: string | null;
  linkDeReferencia?: string;
  validadeEmDias?: number | null;
  regras?: readonly RegraDeAplicabilidade[];
}

const quemRevisou = (por: string) =>
  textoObrigatorio(por, 'REVISOR_OBRIGATORIO', 'Informe quem revisou');

const normalizar = (d: DadosDoRequisito): DadosDoRequisito => ({
  nome: textoObrigatorio(d.nome, 'NOME_INVALIDO', 'Nome é obrigatório'),
  nomeSimples: textoObrigatorio(
    d.nomeSimples,
    'NOME_SIMPLES_INVALIDO',
    'Nome simples é obrigatório',
  ),
  descricao: d.descricao.trim(),
  camada: camadaValida(d.camada),
  ...(d.orgaoEmissor !== undefined ? { orgaoEmissor: orgaoEmissor(d.orgaoEmissor) } : {}),
  linkDeReferencia: linkDeReferencia(d.linkDeReferencia),
  ...(d.validadeEmDias !== undefined ? { validadeEmDias: validadeEmDias(d.validadeEmDias) } : {}),
  regras: d.regras.map(criarRegra),
});

/**
 * Exigência cadastrável (documento ou norma) que pode entrar no checklist de uma ficha.
 * Todo requisito cita sua fonte (link) e guarda quando e por quem foi revisado.
 * Requisito inativo continua no catálogo, mas não entra em checklist novo.
 */
export class Requisito {
  private constructor(
    readonly id: string,
    private _dados: DadosDoRequisito,
    private _situacao: SituacaoDoRequisito,
    readonly criadoEm: Date,
    private _revisadoEm: Date,
    private _revisadoPor: string,
  ) {}

  static criar(d: DadosNovoRequisito): Requisito {
    const { id, revisadoPor, agora, ...conteudo } = d;
    return new Requisito(
      textoObrigatorio(id, 'ID_OBRIGATORIO', 'Informe o id'),
      normalizar(conteudo),
      'ativo',
      agora,
      agora,
      quemRevisou(revisadoPor),
    );
  }

  /** Reconstrói a partir da persistência. */
  static restaurar(f: FotoDoRequisito): Requisito {
    const { id, situacao, criadoEm, revisadoEm, revisadoPor, ...conteudo } = f;
    return new Requisito(id, normalizar(conteudo), situacao, criadoEm, revisadoEm, revisadoPor);
  }

  get dados(): DadosDoRequisito {
    return this._dados;
  }
  get situacao(): SituacaoDoRequisito {
    return this._situacao;
  }
  get ativo(): boolean {
    return this._situacao === 'ativo';
  }
  get revisadoEm(): Date {
    return this._revisadoEm;
  }
  get revisadoPor(): string {
    return this._revisadoPor;
  }

  /** Revisão de conteúdo: valida tudo de novo e registra a data e o revisor. */
  revisar(mudancas: RevisaoDoRequisito, por: string, agora: Date): void {
    const revisor = quemRevisou(por);
    const d = this._dados;
    const orgao = comOpcional(d.orgaoEmissor, mudancas.orgaoEmissor);
    const validade = comOpcional(d.validadeEmDias, mudancas.validadeEmDias);
    this._dados = normalizar({
      nome: mudancas.nome ?? d.nome,
      nomeSimples: mudancas.nomeSimples ?? d.nomeSimples,
      descricao: mudancas.descricao ?? d.descricao,
      camada: (mudancas.camada ?? d.camada) as Camada,
      ...(orgao !== undefined ? { orgaoEmissor: orgao } : {}),
      linkDeReferencia: mudancas.linkDeReferencia ?? d.linkDeReferencia,
      ...(validade !== undefined ? { validadeEmDias: validade } : {}),
      regras: mudancas.regras ?? d.regras,
    });
    this._revisadoEm = agora;
    this._revisadoPor = revisor;
  }

  /** Ativar ou inativar também é uma revisão (fica registrado quem e quando). */
  alterarSituacao(situacao: SituacaoDoRequisito, por: string, agora: Date): void {
    if (!SITUACOES_DO_REQUISITO.includes(situacao)) {
      falhar('SITUACAO_INVALIDA', 'Situação deve ser ativo ou inativo');
    }
    this._situacao = situacao;
    this._revisadoEm = agora;
    this._revisadoPor = quemRevisou(por);
  }

  /** Tem o mesmo conteúdo (ignora situação, datas e revisor). */
  temOMesmoConteudoQue(outro: Requisito): boolean {
    return JSON.stringify(this._dados) === JSON.stringify(outro._dados);
  }

  /** Substitui o conteúdo pelo de `outro`, registrando a data e o revisor. */
  adotarConteudoDe(outro: Requisito, por: string, agora: Date): void {
    this._dados = normalizar(outro._dados);
    this._revisadoEm = agora;
    this._revisadoPor = quemRevisou(por);
  }

  aplicaA(perfil: PerfilDaFicha): boolean {
    return regrasAplicam(this._dados.regras, perfil);
  }

  foto(): FotoDoRequisito {
    return {
      id: this.id,
      ...this._dados,
      situacao: this._situacao,
      criadoEm: this.criadoEm,
      revisadoEm: this._revisadoEm,
      revisadoPor: this._revisadoPor,
    };
  }
}

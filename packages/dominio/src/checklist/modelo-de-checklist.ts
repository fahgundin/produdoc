import type { PerfilDaFicha } from './regra-de-aplicabilidade';
import { SITUACOES_DO_REQUISITO, type SituacaoDoRequisito } from './requisito';
import { comOpcional, falhar, normalizarLinhaDeCredito, textoObrigatorio } from './validacoes';

export interface DadosDoModelo {
  /** Ex.: "Pronaf custeio — MT". */
  nome: string;
  descricao: string;
  /** UF a que o modelo se destina (duas letras). */
  uf: string;
  /** Sem linha: modelo geral da UF, usado quando não há um específico para a linha da ficha. */
  linhaDeCredito?: string;
  /** Requisitos agrupados, na ordem em que entram no checklist. */
  requisitoIds: readonly string[];
}

export interface DadosNovoModelo extends DadosDoModelo {
  id: string;
  revisadoPor: string;
  agora: Date;
}

export interface FotoDoModelo extends DadosDoModelo {
  id: string;
  situacao: SituacaoDoRequisito;
  criadoEm: Date;
  revisadoEm: Date;
  revisadoPor: string;
}

export interface RevisaoDoModelo {
  nome?: string;
  descricao?: string;
  uf?: string;
  linhaDeCredito?: string | null;
  requisitoIds?: readonly string[];
}

const quemRevisou = (por: string) =>
  textoObrigatorio(por, 'REVISOR_OBRIGATORIO', 'Informe quem revisou');

const normalizar = (d: DadosDoModelo): DadosDoModelo => {
  const uf = d.uf.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) falhar('UF_INVALIDA', 'UF deve ter duas letras');
  const ids = d.requisitoIds.map((i) => i.trim()).filter(Boolean);
  if (ids.length === 0)
    falhar('MODELO_SEM_REQUISITOS', 'O modelo precisa de ao menos um requisito');
  if (new Set(ids).size !== ids.length) {
    falhar('REQUISITO_REPETIDO', 'Um requisito só pode aparecer uma vez no modelo');
  }
  return {
    nome: textoObrigatorio(d.nome, 'NOME_INVALIDO', 'Nome é obrigatório'),
    descricao: d.descricao.trim(),
    uf,
    ...(d.linhaDeCredito !== undefined
      ? { linhaDeCredito: normalizarLinhaDeCredito(d.linhaDeCredito) }
      : {}),
    requisitoIds: ids,
  };
};

/** Modelo de checklist, ex.: "Pronaf custeio — MT": agrupa requisitos e vale para uma UF (e linha). */
export class ModeloDeChecklist {
  private constructor(
    readonly id: string,
    private _dados: DadosDoModelo,
    private _situacao: SituacaoDoRequisito,
    readonly criadoEm: Date,
    private _revisadoEm: Date,
    private _revisadoPor: string,
  ) {}

  static criar(d: DadosNovoModelo): ModeloDeChecklist {
    const { id, revisadoPor, agora, ...conteudo } = d;
    return new ModeloDeChecklist(
      textoObrigatorio(id, 'ID_OBRIGATORIO', 'Informe o id'),
      normalizar(conteudo),
      'ativo',
      agora,
      agora,
      quemRevisou(revisadoPor),
    );
  }

  static restaurar(f: FotoDoModelo): ModeloDeChecklist {
    const { id, situacao, criadoEm, revisadoEm, revisadoPor, ...conteudo } = f;
    return new ModeloDeChecklist(
      id,
      normalizar(conteudo),
      situacao,
      criadoEm,
      revisadoEm,
      revisadoPor,
    );
  }

  get dados(): DadosDoModelo {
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

  revisar(mudancas: RevisaoDoModelo, por: string, agora: Date): void {
    const revisor = quemRevisou(por);
    const d = this._dados;
    const linha = comOpcional(d.linhaDeCredito, mudancas.linhaDeCredito);
    this._dados = normalizar({
      nome: mudancas.nome ?? d.nome,
      descricao: mudancas.descricao ?? d.descricao,
      uf: mudancas.uf ?? d.uf,
      ...(linha !== undefined ? { linhaDeCredito: linha } : {}),
      requisitoIds: mudancas.requisitoIds ?? d.requisitoIds,
    });
    this._revisadoEm = agora;
    this._revisadoPor = revisor;
  }

  alterarSituacao(situacao: SituacaoDoRequisito, por: string, agora: Date): void {
    if (!SITUACOES_DO_REQUISITO.includes(situacao)) {
      falhar('SITUACAO_INVALIDA', 'Situação deve ser ativo ou inativo');
    }
    this._situacao = situacao;
    this._revisadoEm = agora;
    this._revisadoPor = quemRevisou(por);
  }

  foto(): FotoDoModelo {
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

/**
 * Escolhe o modelo da ficha: entre os ativos da UF dela, o da linha de crédito pretendida;
 * sem esse, o modelo geral da UF (sem linha). Empate: o de menor id (resultado estável).
 */
export function escolherModelo(
  modelos: readonly ModeloDeChecklist[],
  perfil: Pick<PerfilDaFicha, 'uf' | 'linhaDeCredito'>,
): ModeloDeChecklist | undefined {
  const daUf = modelos
    .filter((m) => m.ativo && m.dados.uf === perfil.uf.toUpperCase())
    .sort((a, b) => a.id.localeCompare(b.id));
  const daLinha = perfil.linhaDeCredito
    ? daUf.find((m) => m.dados.linhaDeCredito === perfil.linhaDeCredito)
    : undefined;
  return daLinha ?? daUf.find((m) => m.dados.linhaDeCredito === undefined);
}

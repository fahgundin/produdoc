import type {
  ModeloDeChecklist,
  OrientacaoDeRegularizacao,
  Requisito,
  SituacaoDoRequisito,
} from '@produdoc/dominio';

export interface FiltroDeRequisitos {
  situacao?: SituacaoDoRequisito;
  camada?: number;
}

export interface FiltroDeModelos {
  situacao?: SituacaoDoRequisito;
  uf?: string;
}

export interface FiltroDeOrientacoes {
  requisitoId?: string;
}

/**
 * Porta de saída: o catálogo cadastrável de requisitos, de modelos de checklist e das orientações de
 * regularização de cada requisito (#54).
 * Garante: `salvar*` cria ou substitui pelo id; as buscas devolvem cópias (sem referência
 * compartilhada com o que foi salvo); `listar*` ordena por id; `buscarPorIds` devolve só os que existem;
 * a orientação é guardada inteira, com todas as versões (salvar de novo nunca perde versão antiga).
 * O catálogo é global (não pertence a uma instituição). Implementações vivem em
 * apps/api/src/adaptadores/saida.
 */
export interface RepositorioDeRequisitos {
  salvar(requisito: Requisito): Promise<void>;
  buscarPorId(id: string): Promise<Requisito | undefined>;
  buscarPorIds(ids: readonly string[]): Promise<Requisito[]>;
  listar(filtro?: FiltroDeRequisitos): Promise<Requisito[]>;

  salvarModelo(modelo: ModeloDeChecklist): Promise<void>;
  buscarModeloPorId(id: string): Promise<ModeloDeChecklist | undefined>;
  listarModelos(filtro?: FiltroDeModelos): Promise<ModeloDeChecklist[]>;

  salvarOrientacao(orientacao: OrientacaoDeRegularizacao): Promise<void>;
  buscarOrientacaoPorId(id: string): Promise<OrientacaoDeRegularizacao | undefined>;
  listarOrientacoes(filtro?: FiltroDeOrientacoes): Promise<OrientacaoDeRegularizacao[]>;
}

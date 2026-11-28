import type { ModeloDeChecklist, Requisito, SituacaoDoRequisito } from '@produdoc/dominio';

export interface FiltroDeRequisitos {
  situacao?: SituacaoDoRequisito;
  camada?: number;
}

export interface FiltroDeModelos {
  situacao?: SituacaoDoRequisito;
  uf?: string;
}

/**
 * Porta de saída: o catálogo cadastrável de requisitos e de modelos de checklist.
 * Garante: `salvar*` cria ou substitui pelo id; as buscas devolvem cópias (sem referência
 * compartilhada com o que foi salvo); `listar*` ordena por id; `buscarPorIds` devolve só os que existem.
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
}

import type { SituacaoDaUnidade, UnidadeDeAtendimento } from '@produdoc/dominio';

export interface FiltroDeUnidades {
  situacao?: SituacaoDaUnidade;
  /** Só as unidades que prestam serviço para este requisito do catálogo. */
  requisitoId?: string;
}

/**
 * Porta de saída: o catálogo das unidades de atendimento (#55), global como o de requisitos.
 * Garante: `salvar` cria ou substitui pelo id; as buscas devolvem cópias (sem referência
 * compartilhada com o que foi salvo); `listar` ordena por id e aplica todos os filtros informados.
 * Implementações vivem em apps/api/src/adaptadores/saida.
 */
export interface RepositorioDeUnidades {
  salvar(unidade: UnidadeDeAtendimento): Promise<void>;
  buscarPorId(id: string): Promise<UnidadeDeAtendimento | undefined>;
  listar(filtro?: FiltroDeUnidades): Promise<UnidadeDeAtendimento[]>;
}

import type { FichaFamilia, SituacaoDePendencia } from '@produdoc/dominio';
import { podeVerFicha, type AcessoAFichas, type Ator } from '../acesso';
import type { FiltroDeFichas, RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export class ConsultarFicha {
  constructor(private readonly acesso: AcessoAFichas) {}

  async executar(ator: Ator, id: string): Promise<FichaFamilia> {
    return this.acesso.abrir(ator, id, 'visualizou');
  }
}

/** Filtro da fila: o do repositório mais a pendência, que depende do checklist de cada ficha. */
export interface FiltroDaFila extends FiltroDeFichas {
  /** Id do requisito: só fichas em que ele ainda não está conferido. */
  pendencia?: string;
  /** Situação do item pendente; sem `pendencia`, vale para qualquer item. */
  situacaoDaPendencia?: SituacaoDePendencia;
}

/**
 * Fila do intermediário: só fichas que ele pode ver (as da instituição dele e os leads da fila geral),
 * com história sendo interpretada no topo (#125), depois mensagem encaminhada sem resposta, depois pendência irregular, depois as menos avançadas.
 */
export class ListarFichas {
  constructor(private readonly repositorio: RepositorioDeFichas) {}

  async executar(ator: Ator, filtro: FiltroDaFila = {}): Promise<FichaFamilia[]> {
    const { pendencia, situacaoDaPendencia: situacao, ...doRepositorio } = filtro;
    const criterio = {
      ...(pendencia !== undefined ? { requisitoId: pendencia } : {}),
      ...(situacao !== undefined ? { situacao } : {}),
    };
    const filtraPendencia = Object.keys(criterio).length > 0;
    const fichas = (await this.repositorio.listar(doRepositorio)).filter(
      (f) => podeVerFicha(ator, f) && (!filtraPendencia || f.checklist.temPendencia(criterio)),
    );
    const temIrregular = (f: FichaFamilia) => f.proximoPasso()?.situacao === 'irregular';
    return fichas.sort(
      (a, b) =>
        Number(b.interpretandoHistoria) - Number(a.interpretandoHistoria) ||
        Number(b.aguardandoResposta) - Number(a.aguardandoResposta) ||
        Number(temIrregular(b)) - Number(temIrregular(a)) ||
        a.progresso() - b.progresso(),
    );
  }
}

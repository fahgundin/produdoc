import type { FichaFamilia } from '@produdoc/dominio';
import { podeVerFicha, type AcessoAFichas, type Ator } from '../acesso';
import type { FiltroDeFichas, RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export class ConsultarFicha {
  constructor(private readonly acesso: AcessoAFichas) {}

  async executar(ator: Ator, id: string): Promise<FichaFamilia> {
    return this.acesso.abrir(ator, id, 'visualizou');
  }
}

/**
 * Fila do intermediário: só fichas que ele pode ver (as da instituição dele e os leads da fila geral),
 * com história sendo interpretada no topo (#125), depois mensagem encaminhada sem resposta, depois pendência irregular, depois as menos avançadas.
 */
export class ListarFichas {
  constructor(private readonly repositorio: RepositorioDeFichas) {}

  async executar(ator: Ator, filtro?: FiltroDeFichas): Promise<FichaFamilia[]> {
    const fichas = (await this.repositorio.listar(filtro)).filter((f) => podeVerFicha(ator, f));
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

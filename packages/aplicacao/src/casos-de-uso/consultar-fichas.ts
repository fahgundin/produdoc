import type { FichaFamilia } from '@produdoc/dominio';
import { ErroDeAplicacao } from '../erros';
import type { FiltroDeFichas, RepositorioDeFichas } from '../portas/repositorio-de-fichas';

export class ConsultarFicha {
  constructor(private readonly repositorio: RepositorioDeFichas) {}

  async executar(id: string): Promise<FichaFamilia> {
    const ficha = await this.repositorio.buscarPorId(id);
    if (!ficha) throw new ErroDeAplicacao('FICHA_NAO_ENCONTRADA', 'Ficha não encontrada');
    return ficha;
  }
}

/** Fila do intermediário: fichas com pendência irregular primeiro, depois as menos avançadas. */
export class ListarFichas {
  constructor(private readonly repositorio: RepositorioDeFichas) {}

  async executar(filtro?: FiltroDeFichas): Promise<FichaFamilia[]> {
    const fichas = await this.repositorio.listar(filtro);
    const temIrregular = (f: FichaFamilia) => f.proximoPasso()?.situacao === 'irregular';
    return [...fichas].sort(
      (a, b) => Number(temIrregular(b)) - Number(temIrregular(a)) || a.progresso() - b.progresso(),
    );
  }
}

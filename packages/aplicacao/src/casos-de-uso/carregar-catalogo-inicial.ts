import { catalogoInicialDeMT } from '@produdoc/dominio';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeRequisitos } from '../portas/repositorio-de-requisitos';

/**
 * Seed: carrega o modelo inicial de MT (os 7 documentos que antes eram fixos). Idempotente: o que já
 * existe no catálogo não é tocado, para não desfazer revisões feitas depois.
 */
export class CarregarCatalogoInicial {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar(): Promise<void> {
    const { requisitos, modelo } = catalogoInicialDeMT(this.relogio.agora());
    for (const requisito of requisitos) {
      if (!(await this.catalogo.buscarPorId(requisito.id))) await this.catalogo.salvar(requisito);
    }
    if (!(await this.catalogo.buscarModeloPorId(modelo.id)))
      await this.catalogo.salvarModelo(modelo);
  }
}

import { catalogoInicialDeMT, REVISOR_DO_SEED } from '@produdoc/dominio';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeRequisitos } from '../portas/repositorio-de-requisitos';

/**
 * Seed: carrega o modelo inicial de MT (os 7 documentos que antes eram fixos). Idempotente.
 *
 * Requisito que ainda não existe é criado. Requisito que existe e só foi tocado pelo seed
 * (`revisadoPor` = revisor do seed) acompanha o seed quando o conteúdo curado dele é revisado (#134).
 * Requisito revisado ou inativado por uma pessoa pelo painel nunca é tocado, para não desfazer o trabalho
 * dela. O modelo e os checklists das fichas existentes também não mudam (ADR 0014).
 */
export class CarregarCatalogoInicial {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
    private readonly seed: typeof catalogoInicialDeMT = catalogoInicialDeMT,
  ) {}

  async executar(): Promise<void> {
    const agora = this.relogio.agora();
    const { requisitos, modelo } = this.seed(agora);
    for (const requisito of requisitos) {
      const existente = await this.catalogo.buscarPorId(requisito.id);
      if (!existente) {
        await this.catalogo.salvar(requisito);
      } else if (
        (existente.revisadoPor === REVISOR_DO_SEED ||
          existente.revisadoPor.startsWith(`${REVISOR_DO_SEED}: `)) &&
        !existente.temOMesmoConteudoQue(requisito)
      ) {
        existente.adotarConteudoDe(requisito, requisito.revisadoPor, agora);
        await this.catalogo.salvar(existente);
      }
    }
    if (!(await this.catalogo.buscarModeloPorId(modelo.id)))
      await this.catalogo.salvarModelo(modelo);
  }
}

import type { Relogio } from '../portas/relogio';
import type { RepositorioDeFichas } from '../portas/repositorio-de-fichas';
import { limiteDaRetencao } from './textos';

/**
 * Apaga o que foi guardado antes do consentimento e passou do prazo sem resposta (#120).
 * Devolve quantas fichas foram limpas.
 */
export class ApagarRelatosRetidosVencidos {
  constructor(
    private readonly repositorio: RepositorioDeFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar(): Promise<number> {
    const agora = this.relogio.agora();
    let limpas = 0;
    for (const { id } of await this.repositorio.listar()) {
      // Relê uma a uma: a conversa pode ter andado desde a listagem.
      const ficha = await this.repositorio.buscarPorId(id);
      if (!ficha?.apagarRelatosAnterioresA(limiteDaRetencao(agora), agora)) continue;
      await this.repositorio.salvar(ficha);
      limpas += 1;
    }
    return limpas;
  }
}

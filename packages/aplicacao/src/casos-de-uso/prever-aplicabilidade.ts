import { criarRegra, regrasAplicam, type RegraDeAplicabilidade } from '@produdoc/dominio';
import type { Ator } from '../acesso';
import type { ListarFichas } from './consultar-fichas';

export class PreverAplicabilidade {
  constructor(private readonly fichas: ListarFichas) {}

  async executar(
    ator: Ator,
    regras: RegraDeAplicabilidade[],
    anteriores?: RegraDeAplicabilidade[],
  ) {
    const novas = regras.map(criarRegra);
    const antigas = anteriores?.map(criarRegra);
    const passamAAtender = [];
    const deixamDeAtender = [];
    for (const ficha of await this.fichas.executar(ator)) {
      const perfil = ficha.perfil();
      const antes = antigas !== undefined && regrasAplicam(antigas, perfil);
      const agora = regrasAplicam(novas, perfil);
      const resumo = { id: ficha.id, nomeResponsavel: ficha.nomeResponsavel };
      if (agora && !antes) passamAAtender.push(resumo);
      if (antes && !agora) deixamDeAtender.push(resumo);
    }
    return { passamAAtender, deixamDeAtender };
  }
}

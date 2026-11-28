import type { Autor, FichaFamilia } from '@produdoc/dominio';
import { escolherModelo } from '@produdoc/dominio';
import { ErroDeAplicacao } from './erros';
import type { RepositorioDeRequisitos } from './portas/repositorio-de-requisitos';

/**
 * Monta o checklist de uma ficha a partir do catálogo: escolhe o modelo (o da UF e da linha de crédito
 * da ficha, ou o informado), busca os requisitos e deixa o domínio aplicar as regras de aplicabilidade.
 * Só inclui requisito ativo; nunca remove nem reabre item que a ficha já tem. Não salva a ficha.
 * Sem modelo para a UF, o checklist fica como está (o intermediário pode acrescentar itens à mão).
 */
export class MontadorDeChecklist {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}

  /** Devolve os ids dos itens incluídos. */
  async aplicar(
    ficha: FichaFamilia,
    agora: Date,
    autor: Autor,
    modeloId?: string,
  ): Promise<string[]> {
    const modelo = modeloId
      ? await this.catalogo.buscarModeloPorId(modeloId)
      : escolherModelo(
          await this.catalogo.listarModelos({ situacao: 'ativo', uf: ficha.uf }),
          ficha.perfil(),
        );
    if (modeloId && !modelo) {
      throw new ErroDeAplicacao('MODELO_NAO_ENCONTRADO', 'Modelo de checklist não encontrado');
    }
    if (!modelo) return [];
    const requisitos = await this.catalogo.buscarPorIds(modelo.dados.requisitoIds);
    return ficha.montarChecklist(modelo, requisitos, agora, autor);
  }
}

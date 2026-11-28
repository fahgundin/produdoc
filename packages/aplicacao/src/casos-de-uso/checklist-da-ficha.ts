import type { AlteracaoDeItem, EntradaDeItemAvulso, FichaFamilia } from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { MontadorDeChecklist } from '../montador-de-checklist';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeRequisitos } from '../portas/repositorio-de-requisitos';

/**
 * Casos de uso do checklist de UMA ficha. Todos abrem a ficha pelo `AcessoAFichas`: respeitam a
 * visibilidade por instituição e entram na trilha de acesso. O autor do histórico é o usuário da sessão.
 */

export interface EntradaMontarChecklist {
  ator: Ator;
  fichaId: string;
  /** Sem valor: o sistema escolhe o modelo pela UF e pela linha de crédito da ficha. */
  modeloId?: string;
  simular?: boolean;
  itensPrevistos?: string[];
  modeloPrevisto?: string | null;
}

/** Monta ou completa o checklist da ficha com o catálogo de hoje. Nunca remove nem reabre itens. */
export class MontarChecklistDaFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly montador: MontadorDeChecklist,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    fichaId,
    modeloId,
    simular,
    itensPrevistos,
    modeloPrevisto,
  }: EntradaMontarChecklist): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(ator, fichaId, simular ? 'visualizou' : 'alterou');
    const adicionados = await this.montador.aplicar(
      ficha,
      this.relogio.agora(),
      ator.usuarioId,
      modeloId,
    );
    if (
      (modeloPrevisto !== undefined && (ficha.checklist.modeloId ?? null) !== modeloPrevisto) ||
      (itensPrevistos &&
        (adicionados.length !== itensPrevistos.length ||
          adicionados.some((id, posicao) => id !== itensPrevistos[posicao])))
    ) {
      throw new ErroDeAplicacao(
        'PREVISAO_DESATUALIZADA',
        'O checklist mudou. Gere uma nova prévia.',
      );
    }
    if (!simular) await this.acesso.salvar(ficha);
    return ficha;
  }
}

export type EntradaAcrescentarItem = { ator: Ator; fichaId: string } & (
  { requisitoId: string } | { avulso: Omit<EntradaDeItemAvulso, 'id'> }
);

/** Acrescenta à ficha um requisito do catálogo (ativo) ou uma exigência avulsa só dela. */
export class AcrescentarItemAoChecklist {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar(entrada: EntradaAcrescentarItem): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(entrada.ator, entrada.fichaId, 'alterou');
    const agora = this.relogio.agora();
    const autor = entrada.ator.usuarioId;
    if ('requisitoId' in entrada) {
      const requisito = await this.catalogo.buscarPorId(entrada.requisitoId);
      if (!requisito) {
        throw new ErroDeAplicacao('REQUISITO_NAO_ENCONTRADO', 'Requisito não encontrado');
      }
      ficha.acrescentarRequisito(requisito, agora, autor);
    } else {
      ficha.acrescentarItemAvulso({ ...entrada.avulso, id: this.ids.novo() }, agora, autor);
    }
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaDispensarItem {
  ator: Ator;
  fichaId: string;
  itemId: string;
  motivo: string;
}

export class DispensarItemDoChecklist {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, fichaId, itemId, motivo }: EntradaDispensarItem): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou');
    ficha.dispensarItem(itemId, motivo, this.relogio.agora(), ator.usuarioId);
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaItemDoChecklist {
  ator: Ator;
  fichaId: string;
  itemId: string;
}

export class ReativarItemDoChecklist {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, fichaId, itemId }: EntradaItemDoChecklist): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou');
    ficha.reativarItem(itemId, this.relogio.agora(), ator.usuarioId);
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

export interface EntradaAlterarItem extends EntradaItemDoChecklist {
  mudancas: AlteracaoDeItem;
}

export class AlterarItemDoChecklist {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, fichaId, itemId, mudancas }: EntradaAlterarItem): Promise<FichaFamilia> {
    const ficha = await this.acesso.abrir(ator, fichaId, 'alterou');
    ficha.alterarItem(itemId, mudancas, this.relogio.agora(), ator.usuarioId);
    await this.acesso.salvar(ficha);
    return ficha;
  }
}

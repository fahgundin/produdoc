import {
  ErroDeDominio,
  OrientacaoDeRegularizacao,
  selecionarOrientacao,
  type ConteudoDaOrientacao,
  type FichaFamilia,
  type SelecaoDeOrientacao,
  type VersaoDaOrientacao,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { Relogio } from '../portas/relogio';
import type {
  FiltroDeOrientacoes,
  RepositorioDeRequisitos,
} from '../portas/repositorio-de-requisitos';

/**
 * Orientações de regularização por requisito do catálogo (#54). Como o catálogo, são globais: só o
 * administrador redige, publica e retira; qualquer intermediário lê. O conteúdo é curado por uma
 * pessoa, com fonte; nada aqui gera ou altera texto com IA.
 */
function exigirAdministrador(ator: Ator): void {
  if (ator.papel !== 'administrador-da-instituicao') {
    throw new ErroDeAplicacao('ACESSO_NEGADO', 'Só o administrador cuida das orientações');
  }
}

const orientacaoOuErro = async (repo: RepositorioDeRequisitos, id: string) =>
  (await repo.buscarOrientacaoPorId(id)) ??
  Promise.reject(new ErroDeAplicacao('ORIENTACAO_NAO_ENCONTRADA', 'Orientação não encontrada'));

export interface EntradaCriarOrientacao {
  ator: Ator;
  requisitoId: string;
  conteudo: ConteudoDaOrientacao;
}

/** Cria a orientação de um requisito do catálogo, como rascunho na versão 1. */
export class CriarOrientacao {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    requisitoId,
    conteudo,
  }: EntradaCriarOrientacao): Promise<OrientacaoDeRegularizacao> {
    exigirAdministrador(ator);
    if (!(await this.catalogo.buscarPorId(requisitoId))) {
      throw new ErroDeAplicacao('REQUISITO_NAO_ENCONTRADO', 'Requisito não encontrado');
    }
    const orientacao = OrientacaoDeRegularizacao.criar({
      id: this.ids.novo(),
      requisitoId,
      conteudo,
      por: ator.usuarioId,
      agora: this.relogio.agora(),
    });
    await this.catalogo.salvarOrientacao(orientacao);
    return orientacao;
  }
}

export interface EntradaRedigirOrientacao {
  ator: Ator;
  id: string;
  conteudo: ConteudoDaOrientacao;
}

/** Escreve o rascunho: substitui o aberto ou abre a próxima versão. A publicada não muda. */
export class RedigirOrientacao {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    id,
    conteudo,
  }: EntradaRedigirOrientacao): Promise<OrientacaoDeRegularizacao> {
    exigirAdministrador(ator);
    const orientacao = await orientacaoOuErro(this.catalogo, id);
    orientacao.redigir(conteudo, ator.usuarioId, this.relogio.agora());
    await this.catalogo.salvarOrientacao(orientacao);
    return orientacao;
  }
}

export interface EntradaPublicarOrientacao {
  ator: Ator;
  id: string;
  /** A versão do rascunho que a pessoa revisou. */
  versao: number;
}

/** Publica o rascunho revisado: quem publica é o responsável pela revisão. */
export class PublicarOrientacao {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    id,
    versao,
  }: EntradaPublicarOrientacao): Promise<OrientacaoDeRegularizacao> {
    exigirAdministrador(ator);
    const orientacao = await orientacaoOuErro(this.catalogo, id);
    orientacao.publicar(versao, ator.usuarioId, this.relogio.agora());
    await this.catalogo.salvarOrientacao(orientacao);
    return orientacao;
  }
}

export interface EntradaRetirarOrientacao {
  ator: Ator;
  id: string;
  motivo: string;
}

/** Tira a versão publicada do atendimento; ela continua no histórico. */
export class RetirarOrientacao {
  constructor(
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    id,
    motivo,
  }: EntradaRetirarOrientacao): Promise<OrientacaoDeRegularizacao> {
    exigirAdministrador(ator);
    const orientacao = await orientacaoOuErro(this.catalogo, id);
    orientacao.retirar(motivo, ator.usuarioId, this.relogio.agora());
    await this.catalogo.salvarOrientacao(orientacao);
    return orientacao;
  }
}

export class ListarOrientacoes {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  executar(filtro?: FiltroDeOrientacoes): Promise<OrientacaoDeRegularizacao[]> {
    return this.catalogo.listarOrientacoes(filtro);
  }
}

export class ConsultarOrientacao {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  executar(id: string): Promise<OrientacaoDeRegularizacao> {
    return orientacaoOuErro(this.catalogo, id);
  }
}

/** Uma versão do histórico, publicada ou não: identifica o que foi entregue numa data. */
export class ConsultarVersaoDaOrientacao {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}
  async executar(
    id: string,
    versao: number,
  ): Promise<{ orientacao: OrientacaoDeRegularizacao; versao: VersaoDaOrientacao }> {
    const orientacao = await orientacaoOuErro(this.catalogo, id);
    const encontrada = orientacao.versao(versao);
    if (!encontrada) {
      throw new ErroDeAplicacao('VERSAO_NAO_ENCONTRADA', 'Versão da orientação não encontrada');
    }
    return { orientacao, versao: encontrada };
  }
}

/** Resultado de orientar uma pendência; sempre diz o requisito e, quando há, a versão usada. */
export type OrientacaoDaPendencia = { requisitoId: string | null } & SelecaoDeOrientacao;

/**
 * Escolhe, para uma ficha, a orientação publicada de um requisito que vale para o perfil e a região
 * dela. Sem orientação ou em conflito, devolve "sem orientação confiável" para encaminhar a uma pessoa.
 * Não abre nem salva a ficha: serve ao painel (pelo caso de uso abaixo) e ao bot.
 */
export class OrientadorDePendencias {
  constructor(private readonly catalogo: RepositorioDeRequisitos) {}

  async orientar(ficha: FichaFamilia, requisitoId: string): Promise<SelecaoDeOrientacao> {
    return selecionarOrientacao(
      await this.catalogo.listarOrientacoes({ requisitoId }),
      requisitoId,
      ficha.perfil(),
    );
  }
}

export interface EntradaOrientarPendencia {
  ator: Ator;
  fichaId: string;
  itemId: string;
}

/** Orientação para um item do checklist de uma ficha visível ao ator. Item avulso não tem orientação. */
export class OrientarPendenciaDaFicha {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly orientador: OrientadorDePendencias,
  ) {}

  async executar({ ator, fichaId, itemId }: EntradaOrientarPendencia) {
    const ficha = await this.acesso.abrir(ator, fichaId, 'visualizou');
    const item = ficha.checklist.item(itemId);
    if (!item) {
      throw new ErroDeDominio('ITEM_NAO_ENCONTRADO', 'Item não encontrado no checklist da ficha');
    }
    const resultado: OrientacaoDaPendencia = item.requisitoId
      ? {
          requisitoId: item.requisitoId,
          ...(await this.orientador.orientar(ficha, item.requisitoId)),
        }
      : { requisitoId: null, tipo: 'sem-orientacao-confiavel', motivo: 'ausente' };
    return resultado;
  }
}

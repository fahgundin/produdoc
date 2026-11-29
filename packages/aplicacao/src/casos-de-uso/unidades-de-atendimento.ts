import {
  ErroDeDominio,
  indicarUnidades,
  municipioDeMT,
  UnidadeDeAtendimento,
  type DadosDaUnidade,
  type FichaFamilia,
  type IndicacaoDeUnidades,
} from '@produdoc/dominio';
import type { AcessoAFichas, Ator } from '../acesso';
import { ErroDeAplicacao } from '../erros';
import type { BuscaDeUnidades } from '../portas/busca-de-unidades';
import type { GeradorDeId } from '../portas/gerador-de-id';
import type { ReferenciaDeMunicipios } from '../portas/referencia-de-municipios';
import type { Relogio } from '../portas/relogio';
import type { RepositorioDeRequisitos } from '../portas/repositorio-de-requisitos';
import type { FiltroDeUnidades, RepositorioDeUnidades } from '../portas/repositorio-de-unidades';

/**
 * Unidades de atendimento (#55): onde a família resolve a pendência de um requisito. Como o catálogo
 * e as orientações, são globais: só o administrador cadastra, verifica e retira; qualquer
 * intermediário lê. Só a unidade publicada (verificada por uma pessoa) é indicada.
 */
function exigirAdministrador(ator: Ator): void {
  if (ator.papel !== 'administrador-da-instituicao') {
    throw new ErroDeAplicacao(
      'ACESSO_NEGADO',
      'Só o administrador cuida das unidades de atendimento',
    );
  }
}

const unidadeOuErro = async (repo: RepositorioDeUnidades, id: string) =>
  (await repo.buscarPorId(id)) ??
  Promise.reject(new ErroDeAplicacao('UNIDADE_NAO_ENCONTRADA', 'Unidade não encontrada'));

/** Todo serviço aponta para um requisito que existe no catálogo. */
async function conferirRequisitos(catalogo: RepositorioDeRequisitos, dados: DadosDaUnidade) {
  const ids = [...new Set(dados.servicos.map((s) => s.requisitoId.trim()))];
  const achados = await catalogo.buscarPorIds(ids);
  if (achados.length !== ids.length) {
    throw new ErroDeAplicacao('REQUISITO_NAO_ENCONTRADO', 'Requisito não encontrado no catálogo');
  }
}

export interface EntradaCadastrarUnidade {
  ator: Ator;
  dados: DadosDaUnidade;
}

/** Cadastra uma unidade, a verificar: só entra nas indicações depois de publicada. */
export class CadastrarUnidade {
  constructor(
    private readonly unidades: RepositorioDeUnidades,
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, dados }: EntradaCadastrarUnidade): Promise<UnidadeDeAtendimento> {
    exigirAdministrador(ator);
    const unidade = UnidadeDeAtendimento.criar(
      this.ids.novo(),
      dados,
      { tipo: 'cadastro', por: ator.usuarioId },
      this.relogio.agora(),
    );
    await conferirRequisitos(this.catalogo, dados);
    await this.unidades.salvar(unidade);
    return unidade;
  }
}

export interface EntradaAtualizarUnidade {
  ator: Ator;
  id: string;
  dados: DadosDaUnidade;
}

/** Troca os dados; a unidade volta a "a verificar" até ser conferida de novo. */
export class AtualizarUnidade {
  constructor(
    private readonly unidades: RepositorioDeUnidades,
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id, dados }: EntradaAtualizarUnidade): Promise<UnidadeDeAtendimento> {
    exigirAdministrador(ator);
    const unidade = await unidadeOuErro(this.unidades, id);
    unidade.atualizar(dados, ator.usuarioId, this.relogio.agora());
    await conferirRequisitos(this.catalogo, dados);
    await this.unidades.salvar(unidade);
    return unidade;
  }
}

/** Quem publica conferiu os dados na fonte e fica registrado como quem verificou. */
export class PublicarUnidade {
  constructor(
    private readonly unidades: RepositorioDeUnidades,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id }: { ator: Ator; id: string }): Promise<UnidadeDeAtendimento> {
    exigirAdministrador(ator);
    const unidade = await unidadeOuErro(this.unidades, id);
    unidade.publicar(ator.usuarioId, this.relogio.agora());
    await this.unidades.salvar(unidade);
    return unidade;
  }
}

export interface EntradaRetirarUnidade {
  ator: Ator;
  id: string;
  motivo: string;
}

/** Tira a unidade das indicações; o registro fica. */
export class RetirarUnidade {
  constructor(
    private readonly unidades: RepositorioDeUnidades,
    private readonly relogio: Relogio,
  ) {}

  async executar({ ator, id, motivo }: EntradaRetirarUnidade): Promise<UnidadeDeAtendimento> {
    exigirAdministrador(ator);
    const unidade = await unidadeOuErro(this.unidades, id);
    unidade.retirar(motivo, ator.usuarioId, this.relogio.agora());
    await this.unidades.salvar(unidade);
    return unidade;
  }
}

export class ListarUnidades {
  constructor(private readonly unidades: RepositorioDeUnidades) {}
  executar(filtro?: FiltroDeUnidades): Promise<UnidadeDeAtendimento[]> {
    return this.unidades.listar(filtro);
  }
}

export class ConsultarUnidade {
  constructor(private readonly unidades: RepositorioDeUnidades) {}
  executar(id: string): Promise<UnidadeDeAtendimento> {
    return unidadeOuErro(this.unidades, id);
  }
}

export interface EntradaBuscarUnidadesExternas {
  ator: Ator;
  requisitoId: string;
  municipio: string;
}

export type ResultadoDaBuscaExterna =
  /** Nenhum provedor adotado: nada foi consultado. */
  | { tipo: 'nao-configurada' }
  /** A fonte falhou: nada foi gravado e o catálogo revisado ficou como estava. */
  | { tipo: 'indisponivel'; provedor: string }
  | {
      tipo: 'concluida';
      provedor: string;
      consultadaEm: Date;
      /** Gravadas como "a verificar": só viram indicação depois de publicadas por uma pessoa. */
      novas: UnidadeDeAtendimento[];
      /** Já estavam no catálogo (mesmo nome e município): não foram repetidas. */
      repetidas: number;
      /** Vieram sem fonte, fora de MT ou incompletas: descartadas. */
      invalidas: number;
    };

/**
 * Procura unidades em fonte externa quando o catálogo revisado não cobre a região (#55). Só o
 * administrador dispara. O que vem fica guardado com a origem e a data da consulta, "a verificar":
 * nunca vira indicação sem uma pessoa conferir e publicar. Falha da fonte não muda nada no catálogo.
 */
export class BuscarUnidadesExternas {
  constructor(
    private readonly busca: BuscaDeUnidades,
    private readonly unidades: RepositorioDeUnidades,
    private readonly catalogo: RepositorioDeRequisitos,
    private readonly ids: GeradorDeId,
    private readonly relogio: Relogio,
  ) {}

  async executar({
    ator,
    requisitoId,
    municipio,
  }: EntradaBuscarUnidadesExternas): Promise<ResultadoDaBuscaExterna> {
    exigirAdministrador(ator);
    const requisito = await this.catalogo.buscarPorId(requisitoId);
    if (!requisito) {
      throw new ErroDeAplicacao('REQUISITO_NAO_ENCONTRADO', 'Requisito não encontrado');
    }
    const oficial = municipioDeMT(municipio);
    if (!oficial) throw new ErroDeDominio('MUNICIPIO_INVALIDO', 'Município fora de Mato Grosso');
    const provedor = this.busca.provedor;
    if (!provedor) return { tipo: 'nao-configurada' };

    const consultadaEm = this.relogio.agora();
    let encontradas;
    try {
      encontradas = await this.busca.buscar({
        requisitoId,
        servico: requisito.dados.nome,
        municipio: oficial,
      });
    } catch {
      return { tipo: 'indisponivel', provedor };
    }

    const catalogo = await this.unidades.listar();
    const novas: UnidadeDeAtendimento[] = [];
    let repetidas = 0;
    let invalidas = 0;
    for (const { servico, ...dados } of encontradas) {
      let unidade: UnidadeDeAtendimento;
      try {
        unidade = UnidadeDeAtendimento.criar(
          this.ids.novo(),
          { ...dados, servicos: [{ requisitoId, descricao: servico }] },
          { tipo: 'busca-externa', provedor, consultadaEm },
          consultadaEm,
        );
      } catch (e) {
        if (!(e instanceof ErroDeDominio)) throw e;
        invalidas++;
        continue;
      }
      if ([...catalogo, ...novas].some((u) => u.mesmaQue(unidade.dados))) {
        repetidas++;
        continue;
      }
      novas.push(unidade);
    }
    for (const unidade of novas) await this.unidades.salvar(unidade);
    return { tipo: 'concluida', provedor, consultadaEm, novas, repetidas, invalidas };
  }
}

/**
 * Indica, para uma ficha, poucas unidades publicadas onde resolver a pendência de um requisito, a
 * partir do município confirmado da ficha. Sem município confirmado, pede esclarecimento; sem
 * unidade, o atendimento encaminha a uma pessoa. Não abre nem salva a ficha: serve ao painel (pelo
 * caso de uso abaixo) e ao bot. Não roteia lead (#27): indicar uma unidade não muda a ficha.
 */
export class IndicadorDeUnidades {
  constructor(
    private readonly unidades: RepositorioDeUnidades,
    private readonly referencias: ReferenciaDeMunicipios,
  ) {}

  async indicar(ficha: FichaFamilia, requisitoId: string): Promise<IndicacaoDeUnidades> {
    // Município dito pelo agricultor ou deduzido da localização é rascunho (#27).
    const municipioConfirmado = ficha.origemDoMunicipio === undefined;
    const oficial = municipioConfirmado ? municipioDeMT(ficha.municipio) : undefined;
    const referencia = oficial ? await this.referencias.pontoDe(ficha.uf, oficial) : undefined;
    return indicarUnidades(await this.unidades.listar({ situacao: 'publicada', requisitoId }), {
      requisitoId,
      uf: ficha.uf,
      municipio: ficha.municipio,
      municipioConfirmado,
      ...(referencia ? { referencia } : {}),
    });
  }
}

/** Indicação para um item do checklist; sempre diz o requisito (nulo em item avulso). */
export type IndicacaoDaPendencia = { requisitoId: string | null } & IndicacaoDeUnidades;

export interface EntradaIndicarUnidades {
  ator: Ator;
  fichaId: string;
  itemId: string;
}

/** Unidades para um item do checklist de uma ficha visível ao ator. Item avulso não tem requisito. */
export class IndicarUnidadesParaPendencia {
  constructor(
    private readonly acesso: AcessoAFichas,
    private readonly indicador: IndicadorDeUnidades,
  ) {}

  async executar({ ator, fichaId, itemId }: EntradaIndicarUnidades): Promise<IndicacaoDaPendencia> {
    const ficha = await this.acesso.abrir(ator, fichaId, 'visualizou');
    const item = ficha.checklist.item(itemId);
    if (!item) {
      throw new ErroDeDominio('ITEM_NAO_ENCONTRADO', 'Item não encontrado no checklist da ficha');
    }
    return item.requisitoId
      ? {
          requisitoId: item.requisitoId,
          ...(await this.indicador.indicar(ficha, item.requisitoId)),
        }
      : { requisitoId: null, tipo: 'sem-unidade' };
  }
}

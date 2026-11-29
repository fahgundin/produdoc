import type { Autor } from '../ficha/acompanhamento';
import type { SituacaoDeDocumento } from '../ficha/documento';
import { SITUACOES_DE_DOCUMENTO } from '../ficha/documento';
import type { ModeloDeChecklist } from './modelo-de-checklist';
import type { PerfilDaFicha } from './regra-de-aplicabilidade';
import type { Requisito } from './requisito';
import {
  camadaValida,
  comOpcional,
  falhar,
  linkDeReferencia,
  omitir,
  orgaoEmissor,
  textoObrigatorio,
  validadeEmDias,
  type Camada,
} from './validacoes';

/** Situações de um item que ainda falta resolver: tudo o que não está `conferido`. */
export const SITUACOES_DE_PENDENCIA = ['pendente', 'enviado', 'irregular'] as const;
export type SituacaoDePendencia = (typeof SITUACOES_DE_PENDENCIA)[number];

/** Sem critério, vale qualquer pendência. */
export interface FiltroDePendencia {
  requisitoId?: string;
  situacao?: SituacaoDePendencia;
}

/** O quanto falta para a documentação da ficha ficar pronta. Só contam os itens não dispensados. */
export interface Prontidao {
  /** Há ao menos um item exigido e todos estão conferidos. Não diz nada sobre aprovação de crédito. */
  readonly pronta: boolean;
  readonly exigidos: number;
  readonly conferidos: number;
  readonly pendentes: number;
  readonly enviados: number;
  readonly irregulares: number;
  /** Só as camadas com item exigido, em ordem. */
  readonly camadas: readonly {
    readonly camada: Camada;
    readonly exigidos: number;
    readonly conferidos: number;
  }[];
}

/** `modelo`: veio do modelo e das regras; `intermediario`: acrescentado à mão nesta ficha. */
export type OrigemDoItem = 'modelo' | 'intermediario';

export interface Dispensa {
  readonly motivo: string;
  readonly por: Autor;
  readonly em: Date;
}

/**
 * Item do checklist de UMA ficha. É cópia do requisito no momento da montagem: mudar o catálogo
 * depois não altera o item. Item dispensado sai do próximo passo e do progresso, mas fica registrado.
 */
export interface ItemDoChecklist {
  /** Único na ficha. Para item do catálogo é o id do requisito. */
  readonly id: string;
  readonly requisitoId?: string;
  readonly origem: OrigemDoItem;
  readonly nome: string;
  readonly nomeSimples: string;
  readonly descricao: string;
  readonly camada: Camada;
  readonly orgaoEmissor?: string;
  readonly linkDeReferencia?: string;
  readonly validadeEmDias?: number;
  readonly situacao: SituacaoDeDocumento;
  readonly observacao?: string;
  readonly anexos?: readonly string[];
  readonly atualizadoEm: Date;
  readonly dispensa?: Dispensa;
}

export interface EntradaDeItemAvulso {
  id: string;
  nome: string;
  nomeSimples: string;
  descricao?: string;
  camada: number;
  orgaoEmissor?: string;
  linkDeReferencia?: string;
  validadeEmDias?: number;
}

/** Alterações de um item. `null` apaga um campo opcional. */
export interface AlteracaoDeItem {
  nome?: string;
  nomeSimples?: string;
  descricao?: string;
  camada?: number;
  orgaoEmissor?: string | null;
  linkDeReferencia?: string;
  validadeEmDias?: number | null;
}

export interface MudancaDeCampo {
  readonly campo: keyof AlteracaoDeItem;
  readonly de: string | number | null;
  readonly para: string | number | null;
}

/** Histórico do checklist: append-only. Cada evento diz quem, quando e o quê. */
export type EventoDoChecklist = { readonly em: Date; readonly autor: Autor } & (
  | { readonly tipo: 'modelo-aplicado'; readonly modeloId: string; readonly itens: string[] }
  | { readonly tipo: 'item-acrescentado'; readonly itemId: string; readonly requisitoId?: string }
  | { readonly tipo: 'item-dispensado'; readonly itemId: string; readonly motivo: string }
  | { readonly tipo: 'item-reativado'; readonly itemId: string }
  | {
      readonly tipo: 'item-alterado';
      readonly itemId: string;
      readonly alteracoes: MudancaDeCampo[];
    }
  | {
      readonly tipo: 'situacao-alterada';
      readonly itemId: string;
      readonly de: SituacaoDeDocumento;
      readonly para: SituacaoDeDocumento;
      readonly observacao?: string;
      readonly anexos?: readonly string[];
    }
);

export interface FotoDoChecklist {
  modeloId?: string;
  itens: ItemDoChecklist[];
  historico: EventoDoChecklist[];
}

/** Só a leitura do checklist; as mudanças passam pela `FichaFamilia`. */
export type LeituraDoChecklist = Pick<
  ChecklistDaFicha,
  | 'modeloId'
  | 'itens'
  | 'ativos'
  | 'historico'
  | 'item'
  | 'proximoPasso'
  | 'progresso'
  | 'completo'
  | 'prontidao'
  | 'temPendencia'
>;

const deRequisito = (r: Requisito, agora: Date, origem: OrigemDoItem): ItemDoChecklist => {
  const d = r.dados;
  return {
    id: r.id,
    requisitoId: r.id,
    origem,
    nome: d.nome,
    nomeSimples: d.nomeSimples,
    descricao: d.descricao,
    camada: d.camada,
    ...(d.orgaoEmissor !== undefined ? { orgaoEmissor: d.orgaoEmissor } : {}),
    linkDeReferencia: d.linkDeReferencia,
    ...(d.validadeEmDias !== undefined ? { validadeEmDias: d.validadeEmDias } : {}),
    situacao: 'pendente',
    atualizadoEm: agora,
  };
};

const autorValido = (autor: Autor): Autor =>
  textoObrigatorio(autor, 'AUTOR_OBRIGATORIO', 'Informe quem fez a ação');

export class ChecklistDaFicha {
  private constructor(
    private _modeloId: string | undefined,
    private _itens: ItemDoChecklist[],
    private readonly _historico: EventoDoChecklist[],
  ) {}

  static vazio(): ChecklistDaFicha {
    return new ChecklistDaFicha(undefined, [], []);
  }

  static restaurar(foto: FotoDoChecklist): ChecklistDaFicha {
    return new ChecklistDaFicha(
      foto.modeloId,
      foto.itens.map((i) => ({ ...i })),
      [...foto.historico],
    );
  }

  get modeloId(): string | undefined {
    return this._modeloId;
  }

  /** Todos os itens, inclusive dispensados, na ordem das camadas (e, dentro da camada, de entrada). */
  get itens(): readonly ItemDoChecklist[] {
    return [...this._itens].sort((a, b) => a.camada - b.camada);
  }

  /** Itens não dispensados: os que contam para o próximo passo e o progresso. */
  get ativos(): readonly ItemDoChecklist[] {
    return this.itens.filter((i) => !i.dispensa);
  }

  get historico(): readonly EventoDoChecklist[] {
    return this._historico;
  }

  item(id: string): ItemDoChecklist | undefined {
    return this._itens.find((i) => i.id === id);
  }

  /**
   * Monta (ou completa) o checklist a partir do modelo: inclui os requisitos ATIVOS que valem para o
   * perfil e que ainda não estão na ficha. Nunca remove nem reabre itens (dispensado continua dispensado).
   * Devolve os ids incluídos.
   */
  aplicarModelo(
    modelo: ModeloDeChecklist,
    requisitos: readonly Requisito[],
    perfil: PerfilDaFicha,
    agora: Date,
    autor: Autor,
  ): string[] {
    const quem = autorValido(autor);
    if (!modelo.ativo) falhar('MODELO_INATIVO', 'Modelo inativo não pode ser aplicado');
    const porId = new Map(requisitos.map((r) => [r.id, r]));
    const novos = modelo.dados.requisitoIds
      .map((id) => porId.get(id))
      .filter((r): r is Requisito => r !== undefined && r.ativo && r.aplicaA(perfil))
      .filter((r) => !this.item(r.id));
    const trocouDeModelo = this._modeloId !== modelo.id;
    if (novos.length === 0 && !trocouDeModelo) return [];
    for (const r of novos) this._itens.push(deRequisito(r, agora, 'modelo'));
    this._modeloId = modelo.id;
    this._historico.push({
      tipo: 'modelo-aplicado',
      em: agora,
      autor: quem,
      modeloId: modelo.id,
      itens: novos.map((r) => r.id),
    });
    return novos.map((r) => r.id);
  }

  /** O intermediário acrescenta à ficha um requisito do catálogo (precisa estar ativo). */
  acrescentarDoCatalogo(requisito: Requisito, agora: Date, autor: Autor): ItemDoChecklist {
    const quem = autorValido(autor);
    if (!requisito.ativo) {
      falhar('REQUISITO_INATIVO', 'Requisito inativo não entra em checklist');
    }
    if (this.item(requisito.id)) {
      falhar('ITEM_JA_NO_CHECKLIST', 'Este requisito já está no checklist da ficha');
    }
    const item = deRequisito(requisito, agora, 'intermediario');
    this._itens.push(item);
    this._historico.push({
      tipo: 'item-acrescentado',
      em: agora,
      autor: quem,
      itemId: item.id,
      requisitoId: requisito.id,
    });
    return item;
  }

  /** O intermediário acrescenta uma exigência que só vale para esta ficha (fora do catálogo). */
  acrescentarAvulso(entrada: EntradaDeItemAvulso, agora: Date, autor: Autor): ItemDoChecklist {
    const quem = autorValido(autor);
    const id = textoObrigatorio(entrada.id, 'ID_OBRIGATORIO', 'Informe o id');
    if (this.item(id)) falhar('ITEM_JA_NO_CHECKLIST', 'Já existe um item com este id na ficha');
    const item: ItemDoChecklist = {
      id,
      origem: 'intermediario',
      nome: textoObrigatorio(entrada.nome, 'NOME_INVALIDO', 'Nome é obrigatório'),
      nomeSimples: textoObrigatorio(
        entrada.nomeSimples,
        'NOME_SIMPLES_INVALIDO',
        'Nome simples é obrigatório',
      ),
      descricao: entrada.descricao?.trim() ?? '',
      camada: camadaValida(entrada.camada),
      ...(entrada.orgaoEmissor !== undefined
        ? { orgaoEmissor: orgaoEmissor(entrada.orgaoEmissor) }
        : {}),
      ...(entrada.linkDeReferencia !== undefined
        ? { linkDeReferencia: linkDeReferencia(entrada.linkDeReferencia) }
        : {}),
      ...(entrada.validadeEmDias !== undefined
        ? { validadeEmDias: validadeEmDias(entrada.validadeEmDias) }
        : {}),
      situacao: 'pendente',
      atualizadoEm: agora,
    };
    this._itens.push(item);
    this._historico.push({ tipo: 'item-acrescentado', em: agora, autor: quem, itemId: id });
    return item;
  }

  atualizarSituacao(
    id: string,
    situacao: SituacaoDeDocumento,
    agora: Date,
    observacao: string | undefined,
    autor: Autor,
  ): void {
    const item = this.itemAtivo(id);
    if (!SITUACOES_DE_DOCUMENTO.includes(situacao)) {
      falhar('SITUACAO_INVALIDA', 'Situação inválida');
    }
    const obs = observacao?.trim();
    if (situacao === 'irregular' && !obs) {
      falhar(
        'OBSERVACAO_OBRIGATORIA',
        'Documento irregular precisa de observação explicando o problema',
      );
    }
    const quem = autorValido(autor);
    if (item.situacao === situacao && item.observacao === obs) return;
    this.trocar({
      ...omitir(item, 'observacao'),
      situacao,
      atualizadoEm: agora,
      ...(obs ? { observacao: obs } : {}),
    });
    this._historico.push({
      tipo: 'situacao-alterada',
      em: agora,
      autor: quem,
      itemId: id,
      de: item.situacao,
      para: situacao,
      ...(obs ? { observacao: obs } : {}),
    });
  }

  anexar(id: string, anexo: string, agora: Date): void {
    const item = this.itemAtivo(id);
    this.trocar({
      ...item,
      atualizadoEm: agora,
      anexos: [...new Set([...(item.anexos ?? []), anexo])],
    });
  }

  /** Dispensa o item para esta ficha. O motivo é obrigatório e fica no histórico. */
  dispensar(id: string, motivo: string, agora: Date, autor: Autor): void {
    const item = this.itemEncontrado(id);
    if (item.dispensa) falhar('ITEM_JA_DISPENSADO', 'O item já está dispensado');
    const razao = textoObrigatorio(motivo, 'MOTIVO_OBRIGATORIO', 'Informe o motivo da dispensa');
    const quem = autorValido(autor);
    this.trocar({
      ...item,
      atualizadoEm: agora,
      dispensa: { motivo: razao, por: quem, em: agora },
    });
    this._historico.push({
      tipo: 'item-dispensado',
      em: agora,
      autor: quem,
      itemId: id,
      motivo: razao,
    });
  }

  reativar(id: string, agora: Date, autor: Autor): void {
    const item = this.itemEncontrado(id);
    if (!item.dispensa) falhar('ITEM_NAO_DISPENSADO', 'O item não está dispensado');
    const quem = autorValido(autor);
    this.trocar({ ...omitir(item, 'dispensa'), atualizadoEm: agora });
    this._historico.push({ tipo: 'item-reativado', em: agora, autor: quem, itemId: id });
  }

  /** Altera o texto, a camada, o link ou a validade do item só nesta ficha. Sem mudança, não registra nada. */
  alterar(id: string, mudancas: AlteracaoDeItem, agora: Date, autor: Autor): void {
    const item = this.itemAtivo(id);
    const quem = autorValido(autor);
    const alteracoes: MudancaDeCampo[] = [];
    const registrar = (
      campo: MudancaDeCampo['campo'],
      de: string | number | undefined,
      para: string | number | undefined,
    ) => {
      if (de !== para) alteracoes.push({ campo, de: de ?? null, para: para ?? null });
    };

    const nome =
      mudancas.nome === undefined
        ? item.nome
        : textoObrigatorio(mudancas.nome, 'NOME_INVALIDO', 'Nome é obrigatório');
    const nomeSimples =
      mudancas.nomeSimples === undefined
        ? item.nomeSimples
        : textoObrigatorio(
            mudancas.nomeSimples,
            'NOME_SIMPLES_INVALIDO',
            'Nome simples é obrigatório',
          );
    const descricao = mudancas.descricao === undefined ? item.descricao : mudancas.descricao.trim();
    const camada = mudancas.camada === undefined ? item.camada : camadaValida(mudancas.camada);
    const orgao = comOpcional(
      item.orgaoEmissor,
      mudancas.orgaoEmissor === undefined || mudancas.orgaoEmissor === null
        ? mudancas.orgaoEmissor
        : orgaoEmissor(mudancas.orgaoEmissor),
    );
    const link =
      mudancas.linkDeReferencia === undefined
        ? item.linkDeReferencia
        : linkDeReferencia(mudancas.linkDeReferencia);
    const validade = comOpcional(
      item.validadeEmDias,
      mudancas.validadeEmDias === undefined || mudancas.validadeEmDias === null
        ? mudancas.validadeEmDias
        : validadeEmDias(mudancas.validadeEmDias),
    );

    registrar('nome', item.nome, nome);
    registrar('nomeSimples', item.nomeSimples, nomeSimples);
    registrar('descricao', item.descricao, descricao);
    registrar('camada', item.camada, camada);
    registrar('orgaoEmissor', item.orgaoEmissor, orgao);
    registrar('linkDeReferencia', item.linkDeReferencia, link);
    registrar('validadeEmDias', item.validadeEmDias, validade);
    if (alteracoes.length === 0) return;

    this.trocar({
      ...omitir(item, 'orgaoEmissor', 'linkDeReferencia', 'validadeEmDias'),
      nome,
      nomeSimples,
      descricao,
      camada,
      ...(orgao !== undefined ? { orgaoEmissor: orgao } : {}),
      ...(link !== undefined ? { linkDeReferencia: link } : {}),
      ...(validade !== undefined ? { validadeEmDias: validade } : {}),
      atualizadoEm: agora,
    });
    this._historico.push({ tipo: 'item-alterado', em: agora, autor: quem, itemId: id, alteracoes });
  }

  /**
   * "Um passo por vez": primeiro item irregular; se não houver, o primeiro pendente, na ordem das
   * camadas. Itens dispensados não contam.
   */
  proximoPasso(): ItemDoChecklist | undefined {
    const itens = this.ativos;
    return (
      itens.find((i) => i.situacao === 'irregular') ?? itens.find((i) => i.situacao === 'pendente')
    );
  }

  /** Percentual de itens (não dispensados) conferidos, de 0 a 100. Sem itens, 0. */
  progresso(): number {
    const itens = this.ativos;
    if (itens.length === 0) return 0;
    return Math.round(
      (itens.filter((i) => i.situacao === 'conferido').length / itens.length) * 100,
    );
  }

  /** Há ao menos um item e todos os não dispensados estão conferidos. */
  completo(): boolean {
    const itens = this.ativos;
    return itens.length > 0 && itens.every((i) => i.situacao === 'conferido');
  }

  prontidao(): Prontidao {
    const itens = this.ativos;
    const na = (lista: readonly ItemDoChecklist[], situacao: SituacaoDeDocumento) =>
      lista.filter((i) => i.situacao === situacao).length;
    return {
      pronta: this.completo(),
      exigidos: itens.length,
      conferidos: na(itens, 'conferido'),
      pendentes: na(itens, 'pendente'),
      enviados: na(itens, 'enviado'),
      irregulares: na(itens, 'irregular'),
      camadas: [...new Set(itens.map((i) => i.camada))].map((camada) => {
        const daCamada = itens.filter((i) => i.camada === camada);
        return { camada, exigidos: daCamada.length, conferidos: na(daCamada, 'conferido') };
      }),
    };
  }

  /** Há item exigido, ainda não conferido, que atenda ao filtro? */
  temPendencia({ requisitoId, situacao }: FiltroDePendencia = {}): boolean {
    return this.ativos.some(
      (i) =>
        i.situacao !== 'conferido' &&
        (requisitoId === undefined || i.requisitoId === requisitoId) &&
        (situacao === undefined || i.situacao === situacao),
    );
  }

  foto(): FotoDoChecklist {
    return {
      ...(this._modeloId ? { modeloId: this._modeloId } : {}),
      itens: this.itens.map((i) => ({ ...i })),
      historico: [...this._historico],
    };
  }

  private itemEncontrado(id: string): ItemDoChecklist {
    return (
      this.item(id) ?? falhar('ITEM_NAO_ENCONTRADO', 'Item não encontrado no checklist da ficha')
    );
  }

  private itemAtivo(id: string): ItemDoChecklist {
    const item = this.itemEncontrado(id);
    if (item.dispensa) {
      falhar('ITEM_DISPENSADO', 'Item dispensado: reative-o antes de alterar');
    }
    return item;
  }

  private trocar(novo: ItemDoChecklist): void {
    this._itens = this._itens.map((i) => (i.id === novo.id ? novo : i));
  }
}

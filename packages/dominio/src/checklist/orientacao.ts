import {
  criarRegra,
  normalizarMunicipio,
  regrasAplicam,
  type PerfilDaFicha,
  type RegraDeAplicabilidade,
} from './regra-de-aplicabilidade';
import { falhar, textoObrigatorio } from './validacoes';

/**
 * Orientação de regularização (#54): como resolver a pendência de um requisito do catálogo (#5).
 * É conteúdo curado por uma pessoa, com fonte consultável, nunca texto gerado por IA. Cada versão
 * passa por rascunho → publicado → retirado; só a versão publicada pode ser usada no atendimento.
 * Versão publicada nunca muda: uma revisão de conteúdo abre uma versão nova.
 */

export const ESTADOS_DA_ORIENTACAO = ['rascunho', 'publicado', 'retirado'] as const;
export type EstadoDaOrientacao = (typeof ESTADOS_DA_ORIENTACAO)[number];

export const TIPOS_DE_CANAL = ['presencial', 'telefone', 'site', 'whatsapp', 'email'] as const;
export type TipoDeCanal = (typeof TIPOS_DE_CANAL)[number];

export const TAMANHOS_MAXIMOS_DA_ORIENTACAO = {
  finalidade: 600,
  servico: 200,
  item: 300,
  itens: 15,
  canais: 5,
  motivo: 500,
} as const;

export interface CanalDeAtendimento {
  tipo: TipoDeCanal;
  /** Ex.: "Escritório municipal da Empaer, rua tal" ou o endereço do site. */
  descricao: string;
}

export interface AtendimentoDaOrientacao {
  /** Serviço a procurar, ex.: "Emissão do CAF na Empaer". */
  servico: string;
  canais: readonly CanalDeAtendimento[];
}

export interface ConteudoDaOrientacao {
  /** UF em que a orientação vale (duas letras). */
  uf: string;
  /** Sem municípios: vale para toda a UF. Com municípios: só para eles. */
  municipios?: readonly string[];
  /**
   * Regras sobre o perfil da ficha (posse, atividade, área, linha de crédito), como no catálogo.
   * Vazio = vale para qualquer perfil. A região fica em `uf`/`municipios`, nunca aqui.
   */
  regras: readonly RegraDeAplicabilidade[];
  /** Para que serve resolver a pendência. */
  finalidade: string;
  passos: readonly string[];
  documentosNecessarios: readonly string[];
  atendimento: AtendimentoDaOrientacao;
  /** Link consultável da fonte oficial em que o conteúdo se apoia. Obrigatório. */
  fonte: string;
}

export interface Revisao {
  por: string;
  em: Date;
}

export interface Retirada extends Revisao {
  motivo: string;
}

export interface VersaoDaOrientacao {
  versao: number;
  estado: EstadoDaOrientacao;
  conteudo: ConteudoDaOrientacao;
  redigidaPor: string;
  redigidaEm: Date;
  /** Quem revisou e publicou, e quando. Existe em toda versão publicada ou retirada depois de publicada. */
  revisao?: Revisao;
  retirada?: Retirada;
}

export interface FotoDaOrientacao {
  id: string;
  requisitoId: string;
  criadoEm: Date;
  versoes: readonly VersaoDaOrientacao[];
}

export interface DadosNovaOrientacao {
  id: string;
  requisitoId: string;
  conteudo: ConteudoDaOrientacao;
  por: string;
  agora: Date;
}

const T = TAMANHOS_MAXIMOS_DA_ORIENTACAO;
const LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

const pessoa = (por: string) =>
  textoObrigatorio(por, 'REVISOR_OBRIGATORIO', 'Informe quem redigiu ou revisou');

const limitado = (valor: string, maximo: number, campo: string): string =>
  valor.length <= maximo
    ? valor
    : falhar('TEXTO_LONGO_DEMAIS', `${campo} passa de ${maximo} caracteres`);

const textos = (valores: readonly string[], campo: string): string[] => {
  const limpos = valores.map((v) => v.trim()).filter(Boolean);
  if (limpos.length > T.itens) {
    falhar('LISTA_LONGA_DEMAIS', `${campo}: no máximo ${T.itens} itens`);
  }
  return limpos.map((v) => limitado(v, T.item, campo));
};

const fonte = (valor: string | undefined): string => {
  const link = valor?.trim();
  if (!link) return falhar('FONTE_OBRIGATORIA', 'Informe o link da fonte oficial');
  return LINK.test(link)
    ? link
    : falhar('FONTE_INVALIDA', 'A fonte deve ser um link http:// ou https://');
};

const canal = (c: CanalDeAtendimento): CanalDeAtendimento => {
  if (!TIPOS_DE_CANAL.includes(c.tipo)) falhar('CANAL_INVALIDO', `Canal inválido: ${c.tipo}`);
  const descricao = c.descricao.trim();
  if (!descricao) falhar('CANAL_INVALIDO', 'Descreva o canal de atendimento');
  return { tipo: c.tipo, descricao: limitado(descricao, T.item, 'Canal') };
};

const regraDePerfil = (r: RegraDeAplicabilidade): RegraDeAplicabilidade => {
  if (r.ufs !== undefined || r.municipios !== undefined) {
    falhar('REGRA_INVALIDA', 'A região da orientação vai em uf e municípios, não nas regras');
  }
  return criarRegra(r);
};

function normalizar(c: ConteudoDaOrientacao): ConteudoDaOrientacao {
  const uf = c.uf.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) falhar('UF_INVALIDA', 'UF deve ter duas letras');
  let municipios: string[] | undefined;
  if (c.municipios !== undefined) {
    municipios = c.municipios.map((m) => m.trim());
    if (municipios.length === 0 || municipios.some((m) => !normalizarMunicipio(m))) {
      falhar('MUNICIPIOS_INVALIDOS', 'Informe os municípios ou deixe a orientação valer para a UF');
    }
  }
  const finalidade = textoObrigatorio(
    c.finalidade,
    'FINALIDADE_OBRIGATORIA',
    'Diga para que serve resolver a pendência',
  );
  const passos = textos(c.passos, 'Passos');
  if (passos.length === 0) falhar('PASSOS_OBRIGATORIOS', 'Informe ao menos um passo');
  const servico = textoObrigatorio(
    c.atendimento.servico,
    'SERVICO_OBRIGATORIO',
    'Informe o serviço a procurar',
  );
  if (c.atendimento.canais.length === 0) {
    falhar('CANAL_OBRIGATORIO', 'Informe ao menos um canal de atendimento');
  }
  if (c.atendimento.canais.length > T.canais) {
    falhar('LISTA_LONGA_DEMAIS', `Canais: no máximo ${T.canais}`);
  }
  return {
    uf,
    ...(municipios ? { municipios: [...new Set(municipios)] } : {}),
    regras: c.regras.map(regraDePerfil),
    finalidade: limitado(finalidade, T.finalidade, 'Finalidade'),
    passos,
    documentosNecessarios: textos(c.documentosNecessarios, 'Documentos necessários'),
    atendimento: {
      servico: limitado(servico, T.servico, 'Serviço'),
      canais: c.atendimento.canais.map(canal),
    },
    fonte: fonte(c.fonte),
  };
}

export class OrientacaoDeRegularizacao {
  private constructor(
    readonly id: string,
    readonly requisitoId: string,
    readonly criadoEm: Date,
    private _versoes: VersaoDaOrientacao[],
  ) {}

  static criar(d: DadosNovaOrientacao): OrientacaoDeRegularizacao {
    return new OrientacaoDeRegularizacao(
      textoObrigatorio(d.id, 'ID_OBRIGATORIO', 'Informe o id'),
      textoObrigatorio(d.requisitoId, 'REQUISITO_OBRIGATORIO', 'Informe o requisito'),
      d.agora,
      [
        {
          versao: 1,
          estado: 'rascunho',
          conteudo: normalizar(d.conteudo),
          redigidaPor: pessoa(d.por),
          redigidaEm: d.agora,
        },
      ],
    );
  }

  static restaurar(f: FotoDaOrientacao): OrientacaoDeRegularizacao {
    return new OrientacaoDeRegularizacao(
      f.id,
      f.requisitoId,
      f.criadoEm,
      f.versoes.map((v) => ({ ...v, conteudo: normalizar(v.conteudo) })),
    );
  }

  get versoes(): readonly VersaoDaOrientacao[] {
    return this._versoes;
  }

  /** Data da última mudança (redação, publicação ou retirada). */
  get atualizadaEm(): Date {
    const datas = this._versoes.flatMap((v) => [v.redigidaEm, v.revisao?.em, v.retirada?.em]);
    return new Date(Math.max(...datas.filter((d): d is Date => d !== undefined).map(Number)));
  }

  /** A versão publicada, a única que pode ser usada no atendimento. */
  vigente(): VersaoDaOrientacao | undefined {
    return this._versoes.find((v) => v.estado === 'publicado');
  }

  versao(numero: number): VersaoDaOrientacao | undefined {
    return this._versoes.find((v) => v.versao === numero);
  }

  private get ultima(): VersaoDaOrientacao {
    return this._versoes[this._versoes.length - 1]!;
  }

  /** Escreve o rascunho: substitui o aberto ou, se não houver, abre a próxima versão. */
  redigir(conteudo: ConteudoDaOrientacao, por: string, agora: Date): VersaoDaOrientacao {
    const autor = pessoa(por);
    const rascunho: VersaoDaOrientacao = {
      versao: this.ultima.estado === 'rascunho' ? this.ultima.versao : this.ultima.versao + 1,
      estado: 'rascunho',
      conteudo: normalizar(conteudo),
      redigidaPor: autor,
      redigidaEm: agora,
    };
    this._versoes =
      this.ultima.estado === 'rascunho'
        ? [...this._versoes.slice(0, -1), rascunho]
        : [...this._versoes, rascunho];
    return rascunho;
  }

  /**
   * Publica o rascunho depois da revisão humana. `versao` é a que a pessoa revisou: se o rascunho
   * mudou de número, a publicação é recusada. A versão publicada antes passa a retirada.
   */
  publicar(versao: number, por: string, agora: Date): VersaoDaOrientacao {
    const revisor = pessoa(por);
    const rascunho = this.ultima;
    if (rascunho.estado !== 'rascunho') {
      falhar('SEM_RASCUNHO', 'Não há rascunho para publicar');
    }
    if (rascunho.versao !== versao) {
      falhar('VERSAO_DESATUALIZADA', `O rascunho aberto é a versão ${rascunho.versao}`);
    }
    const publicada: VersaoDaOrientacao = {
      ...rascunho,
      estado: 'publicado',
      revisao: { por: revisor, em: agora },
    };
    this._versoes = this._versoes.map((v) =>
      v.versao === versao
        ? publicada
        : v.estado === 'publicado'
          ? {
              ...v,
              estado: 'retirado',
              retirada: { por: revisor, em: agora, motivo: `Substituída pela versão ${versao}` },
            }
          : v,
    );
    return publicada;
  }

  /** Tira a versão publicada do atendimento. O conteúdo fica no histórico. */
  retirar(motivo: string, por: string, agora: Date): VersaoDaOrientacao {
    const quem = pessoa(por);
    const texto = limitado(
      textoObrigatorio(motivo, 'MOTIVO_OBRIGATORIO', 'Informe o motivo da retirada'),
      T.motivo,
      'Motivo',
    );
    const vigente = this.vigente() ?? falhar('SEM_VERSAO_PUBLICADA', 'Não há versão publicada');
    const retirada: VersaoDaOrientacao = {
      ...vigente,
      estado: 'retirado',
      retirada: { por: quem, em: agora, motivo: texto },
    };
    this._versoes = this._versoes.map((v) => (v.versao === vigente.versao ? retirada : v));
    return retirada;
  }

  foto(): FotoDaOrientacao {
    return {
      id: this.id,
      requisitoId: this.requisitoId,
      criadoEm: this.criadoEm,
      versoes: this._versoes,
    };
  }
}

export type SelecaoDeOrientacao =
  | { tipo: 'orientacao'; orientacaoId: string; versao: VersaoDaOrientacao }
  | { tipo: 'sem-orientacao-confiavel'; motivo: 'ausente' | 'conflito' };

const valeNaRegiao = (c: ConteudoDaOrientacao, perfil: PerfilDaFicha): boolean =>
  c.uf === perfil.uf.trim().toUpperCase() &&
  (c.municipios === undefined ||
    (normalizarMunicipio(perfil.municipio) !== '' &&
      c.municipios.map(normalizarMunicipio).includes(normalizarMunicipio(perfil.municipio))));

/** Municipal pesa mais que estadual; com regra de perfil pesa mais que geral. */
const especificidade = (c: ConteudoDaOrientacao) =>
  (c.municipios ? 2 : 0) + (c.regras.length > 0 ? 1 : 0);

/**
 * Escolhe a orientação publicada do requisito que vale para o perfil e a região da ficha.
 * Entre as que valem, fica a mais específica. Nenhuma, ou duas igualmente específicas (conflito),
 * devolvem "sem orientação confiável": o atendimento encaminha a uma pessoa, sem improvisar.
 */
export function selecionarOrientacao(
  orientacoes: readonly OrientacaoDeRegularizacao[],
  requisitoId: string,
  perfil: PerfilDaFicha,
): SelecaoDeOrientacao {
  const candidatas = orientacoes.flatMap((o) => {
    const v = o.requisitoId === requisitoId ? o.vigente() : undefined;
    return v && valeNaRegiao(v.conteudo, perfil) && regrasAplicam(v.conteudo.regras, perfil)
      ? [{ orientacaoId: o.id, versao: v, peso: especificidade(v.conteudo) }]
      : [];
  });
  if (candidatas.length === 0) return { tipo: 'sem-orientacao-confiavel', motivo: 'ausente' };
  const maior = Math.max(...candidatas.map((c) => c.peso));
  const topo = candidatas.filter((c) => c.peso === maior);
  if (topo.length > 1) return { tipo: 'sem-orientacao-confiavel', motivo: 'conflito' };
  const { orientacaoId, versao } = topo[0]!;
  return { tipo: 'orientacao', orientacaoId, versao };
}

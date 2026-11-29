import { Cpf } from '../compartilhado/cpf';
import { falhar, omitir, textoObrigatorio } from '../checklist/validacoes';

/**
 * Impedimento (#76): um motivo, além da documentação, que pode travar o avanço de um atendimento
 * (garantia, valor disponível, análise pendente). É um REGISTRO do que alguém informou, nunca uma
 * decisão: o produto não concede nem recusa crédito, não avalia garantia, não calcula valor e não
 * transforma ausência de informação em "sem garantia". Não existe tipo "sem garantia" nem estado
 * "aceito": quem decide é a instituição. O histórico é o conjunto de eventos da linha do tempo
 * (append-only): resolver ou descartar nunca apaga o que foi registrado antes.
 */
export const TIPOS_DE_IMPEDIMENTO = [
  'documental',
  'garantia-nao-informada',
  'garantia-a-avaliar',
  'garantia-insuficiente-ou-recusada',
  'valor-disponivel-insuficiente',
  'aguardando-analise',
  'outro',
] as const;
export type TipoDeImpedimento = (typeof TIPOS_DE_IMPEDIMENTO)[number];

/** De quem veio a informação. */
export const ORIGENS_DO_IMPEDIMENTO = [
  'relato-do-produtor',
  'consultor',
  'retorno-da-instituicao',
] as const;
export type OrigemDoImpedimento = (typeof ORIGENS_DO_IMPEDIMENTO)[number];

export const ESTADOS_DO_IMPEDIMENTO = ['a-avaliar', 'ativo', 'resolvido', 'descartado'] as const;
export type EstadoDoImpedimento = (typeof ESTADOS_DO_IMPEDIMENTO)[number];

/** Resolvido e descartado reabrem (para `ativo` ou `a-avaliar`); nada é apagado. */
export const TRANSICOES_DO_IMPEDIMENTO: Record<
  EstadoDoImpedimento,
  readonly EstadoDoImpedimento[]
> = {
  'a-avaliar': ['ativo', 'resolvido', 'descartado'],
  ativo: ['a-avaliar', 'resolvido', 'descartado'],
  resolvido: ['a-avaliar', 'ativo'],
  descartado: ['a-avaliar', 'ativo'],
};

export const TAMANHOS_MAXIMOS_DO_IMPEDIMENTO = { justificativa: 1000, proximoPasso: 500 } as const;

export const CAMPOS_ALTERAVEIS_DO_IMPEDIMENTO = ['responsavelId', 'proximoPasso'] as const;
export type CampoAlteravelDoImpedimento = (typeof CAMPOS_ALTERAVEIS_DO_IMPEDIMENTO)[number];

export interface FechamentoDoImpedimento {
  readonly estado: 'resolvido' | 'descartado';
  readonly origem: OrigemDoImpedimento;
  readonly justificativa: string;
  readonly por: string;
  readonly em: Date;
}

export interface Impedimento {
  readonly id: string;
  readonly tipo: TipoDeImpedimento;
  /** Origem da informação que motivou o registro. */
  readonly origem: OrigemDoImpedimento;
  readonly estado: EstadoDoImpedimento;
  /** O que foi informado. Nunca é reescrita; obrigatória no tipo `outro`. */
  readonly justificativa?: string;
  /** Id do intermediário que responde pela próxima providência. */
  readonly responsavelId: string;
  readonly proximoPasso: string;
  readonly criadoPor: string;
  readonly criadoEm: Date;
  readonly atualizadoEm: Date;
  /** Só enquanto `resolvido` ou `descartado`; fechamentos anteriores ficam na linha do tempo. */
  readonly fechamento?: FechamentoDoImpedimento;
}

export interface EntradaDeImpedimento {
  id: string;
  tipo: TipoDeImpedimento;
  origem: OrigemDoImpedimento;
  /** Sem valor: `ativo` para retorno da instituição, `a-avaliar` nos demais. */
  estado?: 'a-avaliar' | 'ativo';
  justificativa?: string;
  responsavelId: string;
  proximoPasso: string;
}

export interface AlteracaoDeImpedimento {
  responsavelId?: string;
  proximoPasso?: string;
}

export interface MudancaDeCampoDoImpedimento {
  readonly campo: CampoAlteravelDoImpedimento;
  readonly de: string;
  readonly para: string;
}

/** Eventos dos impedimentos na linha do tempo da ficha (append-only). */
export type EventoDoImpedimento = {
  readonly em: Date;
  readonly autor: string;
  readonly impedimentoId: string;
  readonly impedimento: TipoDeImpedimento;
} & (
  | {
      readonly tipo: 'impedimento-registrado';
      readonly origem: OrigemDoImpedimento;
      readonly estado: EstadoDoImpedimento;
      readonly justificativa?: string;
    }
  | { readonly tipo: 'impedimento-alterado'; readonly alteracoes: MudancaDeCampoDoImpedimento[] }
  | {
      readonly tipo: 'estado-do-impedimento-alterado';
      readonly de: EstadoDoImpedimento;
      readonly para: EstadoDoImpedimento;
      readonly origem: OrigemDoImpedimento;
      readonly justificativa?: string;
    }
);

/** Estados em que o impedimento ainda está aberto. */
export const estaAberto = (i: Impedimento): boolean =>
  i.estado === 'a-avaliar' || i.estado === 'ativo';

/**
 * Resumo para consulta (inclusive futura, pelo bot): sem texto livre nem identificação de pessoas.
 * `prontidaoDocumental` vem só do checklist e `atendimentoImpedido` só dos impedimentos: um não
 * decide o outro, e nenhum dos dois é liberação de crédito (decisão da instituição).
 */
export interface ResumoDeImpedimentos {
  /** De quem é a próxima ação sobre os documentos. */
  readonly prontidaoDocumental: 'com-a-familia' | 'aguardando-conferencia' | 'concluido';
  /** Há impedimento `ativo`. Impedimento `a-avaliar` ainda não confirma impedimento. */
  readonly atendimentoImpedido: boolean;
  readonly abertos: number;
  readonly fechados: number;
  /** Só os abertos, na ordem em que foram registrados. */
  readonly impedimentos: readonly {
    readonly id: string;
    readonly tipo: TipoDeImpedimento;
    readonly estado: 'a-avaliar' | 'ativo';
    readonly origem: OrigemDoImpedimento;
    readonly atualizadoEm: Date;
  }[];
}

export const resumirImpedimentos = (
  impedimentos: readonly Impedimento[],
  prontidaoDocumental: ResumoDeImpedimentos['prontidaoDocumental'],
): ResumoDeImpedimentos => {
  const abertos = impedimentos.filter(estaAberto);
  return {
    prontidaoDocumental,
    atendimentoImpedido: abertos.some((i) => i.estado === 'ativo'),
    abertos: abertos.length,
    fechados: impedimentos.length - abertos.length,
    impedimentos: abertos.map((i) => ({
      id: i.id,
      tipo: i.tipo,
      estado: i.estado as 'a-avaliar' | 'ativo',
      origem: i.origem,
      atualizadoEm: i.atualizadoEm,
    })),
  };
};

type CampoDeTexto = keyof typeof TAMANHOS_MAXIMOS_DO_IMPEDIMENTO;

/** Texto sem CPF aberto e dentro do limite; o limite vale para o texto gravado (já mascarado). */
const textoSeguro = (campo: CampoDeTexto, valor: string): string => {
  const limite = TAMANHOS_MAXIMOS_DO_IMPEDIMENTO[campo];
  const mascarado = Cpf.mascararEmTexto(valor);
  if (mascarado.length > limite) {
    falhar(
      'TEXTO_LONGO_DEMAIS',
      `O campo ${campo} pode ter no máximo ${limite} caracteres (um CPF digitado é mascarado e ocupa 14)`,
    );
  }
  return mascarado;
};

const proximoPassoValido = (v: string) =>
  textoSeguro(
    'proximoPasso',
    textoObrigatorio(v, 'PROXIMO_PASSO_OBRIGATORIO', 'Informe o próximo passo'),
  );
const responsavelValido = (v: string) =>
  textoObrigatorio(v, 'RESPONSAVEL_OBRIGATORIO', 'Informe o responsável pelo impedimento');

const incluida = <T extends string>(
  lista: readonly T[],
  valor: T,
  codigo: string,
  texto: string,
) => (lista.includes(valor) ? valor : falhar(codigo, texto));

/**
 * Quem pode afirmar o quê. As regras valem só ao AFIRMAR o impedimento (registrar, ir para `ativo` ou
 * `a-avaliar`, inclusive reabrir): garantia insuficiente ou recusada só vale como informação da
 * instituição; valor insuficiente dito pelo produtor é um relato e não passa a `ativo`. Resolver e
 * descartar aceitam qualquer origem, sempre com justificativa; a origem fica no histórico.
 */
function exigirOrigemCompativel(
  tipo: TipoDeImpedimento,
  origem: OrigemDoImpedimento,
  estado: EstadoDoImpedimento,
) {
  if (estado === 'descartado' || estado === 'resolvido') return;
  if (tipo === 'garantia-insuficiente-ou-recusada' && origem !== 'retorno-da-instituicao') {
    falhar(
      'ORIGEM_INCOMPATIVEL',
      'Garantia insuficiente ou recusada só vale como informação da instituição; sem o retorno dela, use "garantia a avaliar"',
    );
  }
  if (
    tipo === 'valor-disponivel-insuficiente' &&
    origem === 'relato-do-produtor' &&
    estado === 'ativo'
  ) {
    falhar(
      'ORIGEM_INCOMPATIVEL',
      'Valor disponível relatado pelo produtor fica a avaliar até haver uma avaliação registrada',
    );
  }
}

export function novoImpedimento(
  entrada: EntradaDeImpedimento,
  autor: string,
  agora: Date,
): Impedimento {
  const tipo = incluida(
    TIPOS_DE_IMPEDIMENTO,
    entrada.tipo,
    'TIPO_INVALIDO',
    'Tipo de impedimento inválido',
  );
  const origem = incluida(
    ORIGENS_DO_IMPEDIMENTO,
    entrada.origem,
    'ORIGEM_INVALIDA',
    'Origem da informação inválida',
  );
  const estado = entrada.estado ?? (origem === 'retorno-da-instituicao' ? 'ativo' : 'a-avaliar');
  incluida(['a-avaliar', 'ativo'] as const, estado, 'ESTADO_INVALIDO', 'Estado inicial inválido');
  exigirOrigemCompativel(tipo, origem, estado);
  const bruta = entrada.justificativa?.trim();
  if (tipo === 'outro' && !bruta) {
    falhar('JUSTIFICATIVA_OBRIGATORIA', 'Informe a justificativa do impedimento do tipo "outro"');
  }
  return {
    id: textoObrigatorio(entrada.id, 'ID_OBRIGATORIO', 'Informe o id'),
    tipo,
    origem,
    estado,
    ...(bruta ? { justificativa: textoSeguro('justificativa', bruta) } : {}),
    responsavelId: responsavelValido(entrada.responsavelId),
    proximoPasso: proximoPassoValido(entrada.proximoPasso),
    criadoPor: autor,
    criadoEm: agora,
    atualizadoEm: agora,
  };
}

/** Muda responsável e próximo passo; a justificativa original nunca muda. */
export function aplicarAlteracaoDeImpedimento(
  impedimento: Impedimento,
  mudancas: AlteracaoDeImpedimento,
  agora: Date,
): { impedimento: Impedimento; alteracoes: MudancaDeCampoDoImpedimento[] } {
  if (!estaAberto(impedimento)) {
    falhar('IMPEDIMENTO_FECHADO', 'Impedimento resolvido ou descartado: reabra antes de alterar');
  }
  const valores = {
    responsavelId:
      mudancas.responsavelId === undefined
        ? impedimento.responsavelId
        : responsavelValido(mudancas.responsavelId),
    proximoPasso:
      mudancas.proximoPasso === undefined
        ? impedimento.proximoPasso
        : proximoPassoValido(mudancas.proximoPasso),
  };
  const alteracoes = CAMPOS_ALTERAVEIS_DO_IMPEDIMENTO.filter(
    (c) => impedimento[c] !== valores[c],
  ).map((campo) => ({ campo, de: impedimento[campo], para: valores[campo] }));
  if (alteracoes.length === 0) return { impedimento, alteracoes };
  return { impedimento: { ...impedimento, ...valores, atualizadoEm: agora }, alteracoes };
}

/**
 * Muda o estado. Toda mudança diz de quem veio a informação. Resolver e descartar exigem
 * justificativa (o retorno ou o motivo); as demais, não. Devolve o texto que vai ao histórico.
 */
export function transitarImpedimento(
  impedimento: Impedimento,
  para: EstadoDoImpedimento,
  origem: OrigemDoImpedimento,
  autor: string,
  agora: Date,
  justificativa?: string,
): { impedimento: Impedimento; justificativa?: string } {
  incluida(ESTADOS_DO_IMPEDIMENTO, para, 'ESTADO_INVALIDO', 'Estado inválido');
  incluida(ORIGENS_DO_IMPEDIMENTO, origem, 'ORIGEM_INVALIDA', 'Origem da informação inválida');
  if (!TRANSICOES_DO_IMPEDIMENTO[impedimento.estado].includes(para)) {
    falhar('TRANSICAO_INVALIDA', `O impedimento não pode ir de ${impedimento.estado} para ${para}`);
  }
  exigirOrigemCompativel(impedimento.tipo, origem, para);
  const bruta = justificativa?.trim();
  const texto = bruta ? textoSeguro('justificativa', bruta) : undefined;
  const fecha = para === 'resolvido' || para === 'descartado';
  if (fecha && !texto) {
    falhar(
      'JUSTIFICATIVA_OBRIGATORIA',
      'Informe o retorno ou o motivo para resolver ou descartar o impedimento',
    );
  }
  return {
    impedimento: {
      ...omitir(impedimento, 'fechamento'),
      estado: para,
      ...(fecha
        ? { fechamento: { estado: para, origem, justificativa: texto!, por: autor, em: agora } }
        : {}),
      atualizadoEm: agora,
    },
    ...(texto ? { justificativa: texto } : {}),
  };
}

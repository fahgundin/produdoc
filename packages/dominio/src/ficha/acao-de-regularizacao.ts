import { Cpf } from '../compartilhado/cpf';
import { comOpcional, falhar, omitir, textoObrigatorio } from '../checklist/validacoes';

/**
 * Ação de regularização (#57): o que está sendo feito para resolver uma pendência do checklist.
 * A ação nunca muda o documento: concluir não confere o item nem declara regularidade ambiental.
 * O histórico dela são os eventos da linha do tempo da ficha (append-only).
 */
export const ESTADOS_DA_ACAO = [
  'a-iniciar',
  'em-andamento',
  'aguardando-orgao',
  'concluida',
] as const;
export type EstadoDaAcao = (typeof ESTADOS_DA_ACAO)[number];

/** Sair de `concluida` é reabrir. Uma ação já começada não volta a `a-iniciar`. */
export const TRANSICOES_DA_ACAO: Record<EstadoDaAcao, readonly EstadoDaAcao[]> = {
  'a-iniciar': ['em-andamento', 'aguardando-orgao', 'concluida'],
  'em-andamento': ['aguardando-orgao', 'concluida'],
  'aguardando-orgao': ['em-andamento', 'concluida'],
  concluida: ['em-andamento', 'aguardando-orgao'],
};

/** De quem depende a próxima providência. `instituicao`: de quem atende (o responsável pela ação). */
export const DEPENDENCIAS_DA_ACAO = ['instituicao', 'familia', 'orgao', 'terceiro'] as const;
export type DependenciaDaAcao = (typeof DEPENDENCIAS_DA_ACAO)[number];

export const TAMANHOS_MAXIMOS_DA_ACAO = {
  descricao: 500,
  proximoPasso: 500,
  justificativa: 1000,
  orgao: 200,
  protocolo: 100,
} as const;

export const CAMPOS_ALTERAVEIS_DA_ACAO = [
  'descricao',
  'responsavelId',
  'proximoPasso',
  'dependeDe',
  'acompanharEm',
  'orgao',
  'protocolo',
  'dataDoProtocolo',
] as const;
export type CampoAlteravelDaAcao = (typeof CAMPOS_ALTERAVEIS_DA_ACAO)[number];

export interface ConclusaoDaAcao {
  /** Evidência ou justificativa informada por quem concluiu. */
  readonly justificativa: string;
  readonly por: string;
  readonly em: Date;
}

export interface AcaoDeRegularizacao {
  readonly id: string;
  /** Item do checklist da ficha (a pendência). */
  readonly itemId: string;
  readonly descricao: string;
  /** Id do intermediário que responde pelo acompanhamento. */
  readonly responsavelId: string;
  readonly proximoPasso: string;
  /** O que foi escolhido; para saber de quem depende agora, use `deQuemDepende`. */
  readonly dependeDe: DependenciaDaAcao;
  /** Data de acompanhamento, `AAAA-MM-DD`. */
  readonly acompanharEm?: string;
  readonly orgao?: string;
  readonly protocolo?: string;
  /** `AAAA-MM-DD`. */
  readonly dataDoProtocolo?: string;
  readonly estado: EstadoDaAcao;
  /** Só enquanto `concluida`; conclusões anteriores ficam na linha do tempo. */
  readonly conclusao?: ConclusaoDaAcao;
  readonly criadaEm: Date;
  readonly atualizadaEm: Date;
}

export interface EntradaDeAcao {
  id: string;
  itemId: string;
  descricao: string;
  responsavelId: string;
  proximoPasso: string;
  dependeDe?: DependenciaDaAcao;
  acompanharEm?: string;
  orgao?: string;
  protocolo?: string;
  dataDoProtocolo?: string;
}

/** Só o que for informado muda; `null` (ou texto em branco) apaga um campo opcional. */
export interface AlteracaoDeAcao {
  descricao?: string;
  responsavelId?: string;
  proximoPasso?: string;
  dependeDe?: DependenciaDaAcao;
  acompanharEm?: string | null;
  orgao?: string | null;
  protocolo?: string | null;
  dataDoProtocolo?: string | null;
}

export interface MudancaDeCampoDaAcao {
  readonly campo: CampoAlteravelDaAcao;
  readonly de: string | null;
  readonly para: string | null;
}

/** Eventos das ações na linha do tempo da ficha. */
export type EventoDaAcao = {
  readonly em: Date;
  readonly autor: string;
  readonly acaoId: string;
  readonly itemId: string;
} & (
  | { readonly tipo: 'acao-criada'; readonly descricao: string }
  | { readonly tipo: 'acao-alterada'; readonly alteracoes: MudancaDeCampoDaAcao[] }
  | {
      readonly tipo: 'estado-da-acao-alterado';
      readonly de: EstadoDaAcao;
      readonly para: EstadoDaAcao;
      readonly justificativa?: string;
    }
);

/** Resumo para consulta (inclusive futura, pelo bot): sem texto livre nem identificação de pessoas. */
export interface AndamentoDasAcoes {
  readonly abertas: number;
  readonly concluidas: number;
  /** Só as abertas, na ordem em que foram criadas. */
  readonly acoes: readonly {
    readonly id: string;
    readonly itemId: string;
    readonly estado: EstadoDaAcao;
    readonly dependeDe: DependenciaDaAcao;
    readonly acompanharEm?: string;
    readonly atualizadaEm: Date;
  }[];
}

/** Aguardando órgão, a próxima providência é dele; nos demais estados, de quem foi escolhido. */
export const deQuemDepende = (acao: AcaoDeRegularizacao): DependenciaDaAcao =>
  acao.estado === 'aguardando-orgao' ? 'orgao' : acao.dependeDe;

export const resumirAndamento = (acoes: readonly AcaoDeRegularizacao[]): AndamentoDasAcoes => {
  const abertas = acoes.filter((a) => a.estado !== 'concluida');
  return {
    abertas: abertas.length,
    concluidas: acoes.length - abertas.length,
    acoes: abertas.map((a) => ({
      id: a.id,
      itemId: a.itemId,
      estado: a.estado,
      dependeDe: deQuemDepende(a),
      ...(a.acompanharEm ? { acompanharEm: a.acompanharEm } : {}),
      atualizadaEm: a.atualizadaEm,
    })),
  };
};

type CampoDeTexto = keyof typeof TAMANHOS_MAXIMOS_DA_ACAO;

/**
 * Texto já aparado, sem CPF aberto e dentro do limite do campo. O limite vale para o texto GRAVADO:
 * a máscara aumenta o texto (11 algarismos viram 14 caracteres), então o tamanho é conferido depois
 * dela. Assim o que está gravado sempre pode ser reenviado numa edição.
 */
const textoSeguro = (campo: CampoDeTexto, valor: string): string => {
  const limite = TAMANHOS_MAXIMOS_DA_ACAO[campo];
  // Número de protocolo pode ter 11 algarismos: nele só se esconde o que é de fato CPF.
  const mascarado =
    campo === 'protocolo' ? Cpf.mascararEmIdentificador(valor) : Cpf.mascararEmTexto(valor);
  if (mascarado.length > limite) {
    falhar(
      'TEXTO_LONGO_DEMAIS',
      `O campo ${campo} pode ter no máximo ${limite} caracteres (um CPF digitado é mascarado e ocupa 14)`,
    );
  }
  return mascarado;
};

const obrigatorio = (campo: CampoDeTexto, valor: string, codigo: string, mensagem: string) =>
  textoSeguro(campo, textoObrigatorio(valor, codigo, mensagem));

const descricaoValida = (v: string) =>
  obrigatorio('descricao', v, 'DESCRICAO_OBRIGATORIA', 'Descreva a ação');
const proximoPassoValido = (v: string) =>
  obrigatorio('proximoPasso', v, 'PROXIMO_PASSO_OBRIGATORIO', 'Informe o próximo passo');
const responsavelValido = (v: string) =>
  textoObrigatorio(v, 'RESPONSAVEL_OBRIGATORIO', 'Informe o responsável pela ação');

const dependenciaValida = (valor: DependenciaDaAcao): DependenciaDaAcao =>
  DEPENDENCIAS_DA_ACAO.includes(valor)
    ? valor
    : falhar('DEPENDENCIA_INVALIDA', 'Dependência da próxima providência inválida');

/** Texto opcional: em branco é o mesmo que ausente. */
const opcional = (campo: 'orgao' | 'protocolo', valor: string | undefined) => {
  const texto = valor?.trim();
  return texto ? textoSeguro(campo, texto) : undefined;
};

const dataOpcional = (valor: string | undefined): string | undefined => {
  const data = valor?.trim();
  if (!data) return undefined;
  const lida = new Date(`${data}T00:00:00Z`);
  // A volta ao texto recusa dia que não existe (30/02 viraria 02/03).
  return /^\d{4}-\d{2}-\d{2}$/.test(data) &&
    !Number.isNaN(lida.getTime()) &&
    lida.toISOString().startsWith(data)
    ? data
    : falhar('DATA_INVALIDA', 'A data deve ser AAAA-MM-DD');
};

const semAusentes = <T extends object>(objeto: T) =>
  Object.fromEntries(Object.entries(objeto).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };

export function novaAcao(entrada: EntradaDeAcao, agora: Date): AcaoDeRegularizacao {
  return {
    id: textoObrigatorio(entrada.id, 'ID_OBRIGATORIO', 'Informe o id'),
    itemId: entrada.itemId,
    descricao: descricaoValida(entrada.descricao),
    responsavelId: responsavelValido(entrada.responsavelId),
    proximoPasso: proximoPassoValido(entrada.proximoPasso),
    dependeDe: dependenciaValida(entrada.dependeDe ?? 'instituicao'),
    ...semAusentes({
      acompanharEm: dataOpcional(entrada.acompanharEm),
      orgao: opcional('orgao', entrada.orgao),
      protocolo: opcional('protocolo', entrada.protocolo),
      dataDoProtocolo: dataOpcional(entrada.dataDoProtocolo),
    }),
    estado: 'a-iniciar',
    criadaEm: agora,
    atualizadaEm: agora,
  };
}

/** Aplica as mudanças; `alteracoes` vazia quer dizer que nada mudou (e a ação volta a mesma). */
export function aplicarAlteracao(
  acao: AcaoDeRegularizacao,
  mudancas: AlteracaoDeAcao,
  agora: Date,
): { acao: AcaoDeRegularizacao; alteracoes: MudancaDeCampoDaAcao[] } {
  if (acao.estado === 'concluida') {
    falhar('ACAO_CONCLUIDA', 'Ação concluída: reabra antes de alterar');
  }
  const novo = <T>(valor: T | undefined, validar: (v: T) => T, atual: T): T =>
    valor === undefined ? atual : validar(valor);
  const novoOpcional = (
    atual: string | undefined,
    valor: string | null | undefined,
    validar: (v: string) => string | undefined,
  ) => comOpcional(atual, typeof valor === 'string' ? (validar(valor) ?? null) : valor);

  let dependeDe = acao.dependeDe;
  if (mudancas.dependeDe !== undefined) {
    const pedido = dependenciaValida(mudancas.dependeDe);
    if (acao.estado !== 'aguardando-orgao') dependeDe = pedido;
    else if (pedido !== 'orgao') {
      falhar(
        'DEPENDENCIA_INCOMPATIVEL',
        'Enquanto a ação aguarda órgão, a próxima providência depende do órgão',
      );
    }
  }
  const valores: Record<CampoAlteravelDaAcao, string | undefined> = {
    descricao: novo(mudancas.descricao, descricaoValida, acao.descricao),
    responsavelId: novo(mudancas.responsavelId, responsavelValido, acao.responsavelId),
    proximoPasso: novo(mudancas.proximoPasso, proximoPassoValido, acao.proximoPasso),
    dependeDe,
    acompanharEm: novoOpcional(acao.acompanharEm, mudancas.acompanharEm, dataOpcional),
    orgao: novoOpcional(acao.orgao, mudancas.orgao, (v) => opcional('orgao', v)),
    protocolo: novoOpcional(acao.protocolo, mudancas.protocolo, (v) => opcional('protocolo', v)),
    dataDoProtocolo: novoOpcional(acao.dataDoProtocolo, mudancas.dataDoProtocolo, dataOpcional),
  };
  const alteracoes = CAMPOS_ALTERAVEIS_DA_ACAO.filter((c) => acao[c] !== valores[c]).map(
    (campo) => ({ campo, de: acao[campo] ?? null, para: valores[campo] ?? null }),
  );
  if (alteracoes.length === 0) return { acao, alteracoes };
  return {
    acao: {
      ...omitir(acao, 'acompanharEm', 'orgao', 'protocolo', 'dataDoProtocolo'),
      ...(semAusentes(valores) as Pick<AcaoDeRegularizacao, CampoAlteravelDaAcao>),
      atualizadaEm: agora,
    },
    alteracoes,
  };
}

/**
 * Move a ação entre os estados. Concluir exige justificativa ou evidência; nas demais transições
 * (inclusive a reabertura) a observação é opcional. Devolve o texto que vai para o histórico.
 */
export function transitarAcao(
  acao: AcaoDeRegularizacao,
  para: EstadoDaAcao,
  autor: string,
  agora: Date,
  justificativa?: string,
): { acao: AcaoDeRegularizacao; justificativa?: string } {
  if (!TRANSICOES_DA_ACAO[acao.estado].includes(para)) {
    falhar('TRANSICAO_INVALIDA', `A ação não pode ir de ${acao.estado} para ${para}`);
  }
  const bruto = justificativa?.trim();
  const texto = bruto ? textoSeguro('justificativa', bruto) : undefined;
  if (para === 'concluida' && !texto) {
    falhar('JUSTIFICATIVA_OBRIGATORIA', 'Informe a justificativa ou a evidência da conclusão');
  }
  return {
    acao: {
      ...omitir(acao, 'conclusao'),
      estado: para,
      ...(para === 'concluida'
        ? { conclusao: { justificativa: texto!, por: autor, em: agora } }
        : {}),
      atualizadaEm: agora,
    },
    ...(texto ? { justificativa: texto } : {}),
  };
}

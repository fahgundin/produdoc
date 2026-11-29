import { Cpf } from '../compartilhado/cpf';
import { falhar, textoObrigatorio } from '../checklist/validacoes';

/**
 * Avaliação ambiental de um imóvel (#85): o que foi verificado sobre a situação ambiental de UM
 * imóvel da ficha, com que fonte, quando, por quem e com quais evidências. É separada da conferência
 * documental: arquivo recebido, documento conferido e situação ambiental verificada são eventos
 * distintos, e nenhum muda o outro automaticamente.
 *
 * Não existe selo de "regularidade ambiental": cada verificação tem o próprio resultado, que vale
 * só para aquela verificação (escopo, fonte, data e alcance). O produto não tira conclusão jurídica
 * nem cria regra ambiental; registra o que alguém verificou.
 *
 * O histórico é append-only: cada registro é uma versão nova; nova consulta nunca apaga a anterior.
 */
export const ESCOPOS_DA_VERIFICACAO_AMBIENTAL = [
  'car-apresentado',
  'embargo-ibama',
  'outro',
] as const;
export type EscopoDaVerificacaoAmbiental = (typeof ESCOPOS_DA_VERIFICACAO_AMBIENTAL)[number];

/**
 * De onde veio o resultado. A origem não substitui a conferência humana: todo registro é feito por
 * uma pessoa da sessão, e relato do produtor nunca conclui "sem pendência".
 */
export const ORIGENS_DA_VERIFICACAO_AMBIENTAL = [
  'relato-do-produtor',
  'consulta-automatizada',
  'avaliacao-do-intermediario',
] as const;
export type OrigemDaVerificacaoAmbiental = (typeof ORIGENS_DA_VERIFICACAO_AMBIENTAL)[number];

export const RESULTADOS_DA_VERIFICACAO_AMBIENTAL = [
  'nao-verificado',
  'inconclusivo',
  'pendencia-identificada',
  'sem-pendencia-identificada',
] as const;
export type ResultadoDaVerificacaoAmbiental = (typeof RESULTADOS_DA_VERIFICACAO_AMBIENTAL)[number];

export const SITUACOES_DA_FONTE_AMBIENTAL = [
  'disponivel',
  'indisponivel',
  'desatualizada',
] as const;
export type SituacaoDaFonteAmbiental = (typeof SITUACOES_DA_FONTE_AMBIENTAL)[number];

/**
 * Sobre o que a consulta de fato respondeu. Consulta pelo CPF do titular (como a de embargo da #23)
 * não identifica um imóvel: o resultado vale para o CPF, e a limitação precisa estar escrita.
 */
export const ALCANCES_DA_VERIFICACAO_AMBIENTAL = [
  'imovel',
  'cpf-do-titular',
  'nao-identificado',
] as const;
export type AlcanceDaVerificacaoAmbiental = (typeof ALCANCES_DA_VERIFICACAO_AMBIENTAL)[number];

export const TIPOS_DE_EVIDENCIA_AMBIENTAL = ['documento-da-ficha', 'referencia-interna'] as const;
export type TipoDeEvidenciaAmbiental = (typeof TIPOS_DE_EVIDENCIA_AMBIENTAL)[number];

export const TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL = {
  descricaoDoImovel: 300,
  identificadorDoImovel: 100,
  descricaoDoEscopo: 200,
  fonte: 200,
  motivo: 1000,
  limitacao: 1000,
  proximaProvidencia: 500,
  referencia: 300,
} as const;

export const MAXIMO_DE_EVIDENCIAS = 20;

/** Resultados que concluem algo sobre a verificação (os outros pedem nova verificação). */
const CONCLUSIVOS: readonly ResultadoDaVerificacaoAmbiental[] = [
  'pendencia-identificada',
  'sem-pendencia-identificada',
];

/** Referência ao imóvel avaliado: texto ou identificador já disponível, sem cadastro geoespacial. */
export interface ReferenciaDoImovel {
  /** Como o imóvel é reconhecido (nome, comunidade, localização descrita). */
  readonly descricao: string;
  /** Identificador já disponível (código do CAR, matrícula), quando houver. */
  readonly identificador?: string;
}

/**
 * Evidência sempre por referência interna: um item do checklist da ficha (o arquivo continua sob as
 * permissões da ficha) ou uma referência textual (número de protocolo, recibo). Nunca um link público.
 */
export type EvidenciaAmbiental =
  | { readonly tipo: 'documento-da-ficha'; readonly itemId: string }
  | { readonly tipo: 'referencia-interna'; readonly referencia: string };

export interface FonteDaVerificacaoAmbiental {
  readonly nome: string;
  readonly situacao: SituacaoDaFonteAmbiental;
}

/** Uma versão do resultado de uma verificação. Nunca é alterada depois de registrada. */
export interface RegistroDeVerificacaoAmbiental {
  /** Sequencial dentro da avaliação (1, 2, 3...). */
  readonly versao: number;
  readonly escopo: EscopoDaVerificacaoAmbiental;
  /** Obrigatória no escopo `outro`. */
  readonly descricaoDoEscopo?: string;
  readonly origem: OrigemDaVerificacaoAmbiental;
  readonly fonte: FonteDaVerificacaoAmbiental;
  /** Quando a consulta ou avaliação foi feita (não quando foi registrada). */
  readonly consultadoEm: Date;
  readonly alcance: AlcanceDaVerificacaoAmbiental;
  readonly resultado: ResultadoDaVerificacaoAmbiental;
  /** Por que não houve conclusão, ou o que há de errado com a fonte. */
  readonly motivo?: string;
  /** O que a verificação não permite concluir sobre o imóvel. Obrigatória fora do alcance `imovel`. */
  readonly limitacao?: string;
  readonly evidencias: readonly EvidenciaAmbiental[];
  /** Ação de regularização (#57) ligada à pendência, quando houver. */
  readonly acaoId?: string;
  readonly proximaProvidencia?: string;
  readonly registradoPor: string;
  readonly registradoEm: Date;
}

export interface AvaliacaoAmbiental {
  readonly id: string;
  readonly imovel: ReferenciaDoImovel;
  /** Todas as versões de todas as verificações, na ordem em que foram registradas. */
  readonly registros: readonly RegistroDeVerificacaoAmbiental[];
  readonly criadoPor: string;
  readonly criadoEm: Date;
  readonly atualizadoEm: Date;
}

export interface EntradaDeAvaliacaoAmbiental {
  id: string;
  imovel: { descricao: string; identificador?: string };
}

export interface EntradaDeVerificacaoAmbiental {
  escopo: EscopoDaVerificacaoAmbiental;
  descricaoDoEscopo?: string;
  origem: OrigemDaVerificacaoAmbiental;
  fonte: { nome: string; situacao: SituacaoDaFonteAmbiental };
  consultadoEm: Date;
  alcance: AlcanceDaVerificacaoAmbiental;
  resultado: ResultadoDaVerificacaoAmbiental;
  motivo?: string;
  limitacao?: string;
  evidencias?: (
    | { tipo: 'documento-da-ficha'; itemId: string }
    | { tipo: 'referencia-interna'; referencia: string }
  )[];
  acaoId?: string;
  proximaProvidencia?: string;
}

/** O que a ficha sabe para validar as referências de um registro. */
export interface ReferenciasDaFicha {
  itemExiste(itemId: string): boolean;
  acaoExiste(acaoId: string): boolean;
}

type CampoDeTexto = keyof typeof TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL;

const textoSeguro = (campo: CampoDeTexto, valor: string, identificador = false): string => {
  const limite = TAMANHOS_MAXIMOS_DA_AVALIACAO_AMBIENTAL[campo];
  const mascarado = identificador ? Cpf.mascararEmIdentificador(valor) : Cpf.mascararEmTexto(valor);
  if (mascarado.length > limite) {
    falhar(
      'TEXTO_LONGO_DEMAIS',
      `O campo ${campo} pode ter no máximo ${limite} caracteres (um CPF digitado é mascarado e ocupa 14)`,
    );
  }
  return mascarado;
};

const opcional = (campo: CampoDeTexto, valor: string | undefined, identificador = false) => {
  const bruto = valor?.trim();
  return bruto ? textoSeguro(campo, bruto, identificador) : undefined;
};

const incluida = <T extends string>(
  lista: readonly T[],
  valor: T,
  codigo: string,
  texto: string,
) => (lista.includes(valor) ? valor : falhar(codigo, texto));

/** Link aberto (http, www) não é evidência: o arquivo fica na ficha, sob as permissões dela. */
const LINK = /(https?:\/\/|www\.)/i;

const normalizar = (texto: string) => texto.trim().toLowerCase().replace(/\s+/g, ' ');

/** Chave que identifica "a mesma verificação" entre versões. */
export const chaveDaVerificacao = (r: {
  escopo: EscopoDaVerificacaoAmbiental;
  descricaoDoEscopo?: string;
}): string => (r.escopo === 'outro' ? `outro:${normalizar(r.descricaoDoEscopo ?? '')}` : r.escopo);

/** Mesma descrição e mesmo identificador (sem diferenciar maiúsculas e espaços) = mesmo imóvel. */
export const mesmoImovel = (a: ReferenciaDoImovel, b: ReferenciaDoImovel): boolean =>
  normalizar(a.descricao) === normalizar(b.descricao) &&
  normalizar(a.identificador ?? '') === normalizar(b.identificador ?? '');

export function novaAvaliacaoAmbiental(
  entrada: EntradaDeAvaliacaoAmbiental,
  autor: string,
  agora: Date,
): AvaliacaoAmbiental {
  const descricao = textoSeguro(
    'descricaoDoImovel',
    textoObrigatorio(
      entrada.imovel?.descricao ?? '',
      'IMOVEL_OBRIGATORIO',
      'Informe qual imóvel é avaliado (uma ficha pode ter mais de um imóvel)',
    ),
  );
  const identificador = opcional('identificadorDoImovel', entrada.imovel.identificador, true);
  return {
    id: textoObrigatorio(entrada.id, 'ID_OBRIGATORIO', 'Informe o id'),
    imovel: { descricao, ...(identificador ? { identificador } : {}) },
    registros: [],
    criadoPor: autor,
    criadoEm: agora,
    atualizadoEm: agora,
  };
}

const dataValida = (d: Date) => d instanceof Date && !Number.isNaN(d.getTime());

function evidenciasValidas(
  entrada: EntradaDeVerificacaoAmbiental['evidencias'],
  referencias: ReferenciasDaFicha,
): EvidenciaAmbiental[] {
  const lista = entrada ?? [];
  if (lista.length > MAXIMO_DE_EVIDENCIAS) {
    falhar('EVIDENCIAS_DEMAIS', `Informe no máximo ${MAXIMO_DE_EVIDENCIAS} evidências`);
  }
  return lista.map((e): EvidenciaAmbiental => {
    if (e.tipo === 'documento-da-ficha') {
      const itemId = e.itemId?.trim() ?? '';
      if (!referencias.itemExiste(itemId)) {
        falhar(
          'EVIDENCIA_DESCONHECIDA',
          'A evidência aponta um documento que não está nesta ficha',
        );
      }
      return { tipo: 'documento-da-ficha', itemId };
    }
    if (e.tipo !== 'referencia-interna') {
      return falhar('EVIDENCIA_INVALIDA', 'Tipo de evidência inválido');
    }
    const referencia = textoSeguro(
      'referencia',
      textoObrigatorio(
        e.referencia ?? '',
        'EVIDENCIA_INVALIDA',
        'Informe a referência da evidência',
      ),
      true,
    );
    if (LINK.test(referencia)) {
      falhar(
        'EVIDENCIA_COM_LINK',
        'Evidência não pode ser um link: anexe o arquivo à ficha ou informe uma referência interna (protocolo, recibo)',
      );
    }
    return { tipo: 'referencia-interna', referencia };
  });
}

/**
 * Valida e monta uma nova versão. Regras (sem inventar regra ambiental, só o que a evidência permite
 * afirmar):
 * - data da consulta inválida ou no futuro é recusada;
 * - `sem-pendencia-identificada` exige fonte disponível, ao menos uma evidência e origem que não seja
 *   só o relato do produtor;
 * - sem conclusão (`nao-verificado`, `inconclusivo`) ou com fonte indisponível/desatualizada, o motivo
 *   é obrigatório;
 * - fora do alcance `imovel`, a limitação é obrigatória;
 * - todo resultado que não seja `sem-pendencia-identificada` pede a próxima providência.
 */
export function novoRegistroDeVerificacao(
  entrada: EntradaDeVerificacaoAmbiental,
  versao: number,
  referencias: ReferenciasDaFicha,
  autor: string,
  agora: Date,
): RegistroDeVerificacaoAmbiental {
  const escopo = incluida(
    ESCOPOS_DA_VERIFICACAO_AMBIENTAL,
    entrada.escopo,
    'ESCOPO_INVALIDO',
    'Escopo da verificação inválido',
  );
  const origem = incluida(
    ORIGENS_DA_VERIFICACAO_AMBIENTAL,
    entrada.origem,
    'ORIGEM_INVALIDA',
    'Origem da verificação inválida',
  );
  const resultado = incluida(
    RESULTADOS_DA_VERIFICACAO_AMBIENTAL,
    entrada.resultado,
    'RESULTADO_INVALIDO',
    'Resultado da verificação inválido',
  );
  const alcance = incluida(
    ALCANCES_DA_VERIFICACAO_AMBIENTAL,
    entrada.alcance,
    'ALCANCE_INVALIDO',
    'Alcance da verificação inválido',
  );
  const situacao = incluida(
    SITUACOES_DA_FONTE_AMBIENTAL,
    entrada.fonte?.situacao,
    'FONTE_INVALIDA',
    'Situação da fonte inválida',
  );
  const nomeDaFonte = textoSeguro(
    'fonte',
    textoObrigatorio(entrada.fonte.nome ?? '', 'FONTE_OBRIGATORIA', 'Informe a fonte consultada'),
  );
  if (!dataValida(entrada.consultadoEm) || entrada.consultadoEm.getTime() > agora.getTime()) {
    falhar(
      'DATA_DA_CONSULTA_INVALIDA',
      'Informe uma data válida para a consulta ou avaliação (não pode estar no futuro)',
    );
  }
  const descricaoDoEscopo = opcional('descricaoDoEscopo', entrada.descricaoDoEscopo);
  if (escopo === 'outro' && !descricaoDoEscopo) {
    falhar('DESCRICAO_DO_ESCOPO_OBRIGATORIA', 'Descreva o que foi verificado no escopo "outro"');
  }
  const evidencias = evidenciasValidas(entrada.evidencias, referencias);
  const motivo = opcional('motivo', entrada.motivo);
  const limitacao = opcional('limitacao', entrada.limitacao);
  const proximaProvidencia = opcional('proximaProvidencia', entrada.proximaProvidencia);
  const acaoId = entrada.acaoId?.trim() || undefined;

  if (resultado === 'sem-pendencia-identificada') {
    if (situacao !== 'disponivel') {
      falhar(
        'FONTE_NAO_PERMITE_CONCLUIR',
        'Fonte indisponível ou desatualizada não permite registrar "sem pendência identificada"',
      );
    }
    if (origem === 'relato-do-produtor') {
      falhar(
        'RELATO_NAO_CONCLUI',
        'O relato do produtor não basta para "sem pendência identificada": registre a consulta ou a avaliação feita',
      );
    }
    if (evidencias.length === 0) {
      falhar(
        'EVIDENCIA_OBRIGATORIA',
        'Informe ao menos uma evidência para registrar "sem pendência identificada"',
      );
    }
  }
  if ((!CONCLUSIVOS.includes(resultado) || situacao !== 'disponivel') && !motivo) {
    falhar(
      'MOTIVO_OBRIGATORIO',
      'Informe o motivo: a verificação não concluiu ou a fonte não estava disponível e atualizada',
    );
  }
  if (alcance !== 'imovel' && !limitacao) {
    falhar(
      'LIMITACAO_OBRIGATORIA',
      'Explique o que esta verificação não permite concluir sobre o imóvel (ex.: consulta só pelo CPF)',
    );
  }
  if (resultado !== 'sem-pendencia-identificada' && !proximaProvidencia) {
    falhar('PROXIMA_PROVIDENCIA_OBRIGATORIA', 'Informe a próxima providência');
  }
  if (acaoId && !referencias.acaoExiste(acaoId)) {
    falhar('ACAO_DESCONHECIDA', 'A ação de regularização informada não está nesta ficha');
  }
  return {
    versao,
    escopo,
    ...(descricaoDoEscopo ? { descricaoDoEscopo } : {}),
    origem,
    fonte: { nome: nomeDaFonte, situacao },
    consultadoEm: entrada.consultadoEm,
    alcance,
    resultado,
    ...(motivo ? { motivo } : {}),
    ...(limitacao ? { limitacao } : {}),
    evidencias,
    ...(acaoId ? { acaoId } : {}),
    ...(proximaProvidencia ? { proximaProvidencia } : {}),
    registradoPor: autor,
    registradoEm: agora,
  };
}

/** Pede nova verificação: sem conclusão ou com fonte que não estava disponível e atualizada. */
export const precisaNovaVerificacao = (r: RegistroDeVerificacaoAmbiental): boolean =>
  !CONCLUSIVOS.includes(r.resultado) || r.fonte.situacao !== 'disponivel';

/** Conclusão que ainda vale como histórico: resultado conclusivo com fonte disponível. */
const conclusivo = (r: RegistroDeVerificacaoAmbiental) => !precisaNovaVerificacao(r);

export interface ResumoDaVerificacaoAmbiental {
  readonly escopo: EscopoDaVerificacaoAmbiental;
  readonly descricaoDoEscopo?: string;
  /** Quantas versões esta verificação já teve. */
  readonly versoes: number;
  /** A versão mais recente, tal como foi registrada. */
  readonly atual: {
    readonly versao: number;
    readonly resultado: ResultadoDaVerificacaoAmbiental;
    readonly origem: OrigemDaVerificacaoAmbiental;
    readonly fonte: FonteDaVerificacaoAmbiental;
    readonly consultadoEm: Date;
    readonly alcance: AlcanceDaVerificacaoAmbiental;
    readonly motivo?: string;
    readonly limitacao?: string;
    readonly proximaProvidencia?: string;
    readonly acaoId?: string;
    readonly evidencias: number;
  };
  readonly precisaNovaVerificacao: boolean;
  /** Última versão conclusiva ANTERIOR à atual, quando a atual pede nova verificação. Só histórico. */
  readonly ultimaConclusiva?: {
    readonly versao: number;
    readonly resultado: ResultadoDaVerificacaoAmbiental;
    readonly consultadoEm: Date;
    readonly alcance: AlcanceDaVerificacaoAmbiental;
  };
}

export interface ResumoDaAvaliacaoAmbiental {
  readonly id: string;
  readonly imovel: ReferenciaDoImovel;
  readonly atualizadoEm: Date;
  readonly verificacoes: readonly ResumoDaVerificacaoAmbiental[];
}

/**
 * Resumo por verificação (o que foi verificado, quando, resultado, limitações e próxima
 * providência), na ordem em que cada verificação apareceu. Não há campo agregado de "regular".
 */
export function resumirAvaliacaoAmbiental(a: AvaliacaoAmbiental): ResumoDaAvaliacaoAmbiental {
  const porChave = new Map<string, RegistroDeVerificacaoAmbiental[]>();
  for (const r of a.registros) {
    const chave = chaveDaVerificacao(r);
    porChave.set(chave, [...(porChave.get(chave) ?? []), r]);
  }
  const verificacoes = [...porChave.values()].map((versoes): ResumoDaVerificacaoAmbiental => {
    const atual = versoes[versoes.length - 1]!;
    const precisa = precisaNovaVerificacao(atual);
    const anterior = precisa ? versoes.slice(0, -1).reverse().find(conclusivo) : undefined;
    return {
      escopo: atual.escopo,
      ...(atual.descricaoDoEscopo ? { descricaoDoEscopo: atual.descricaoDoEscopo } : {}),
      versoes: versoes.length,
      atual: {
        versao: atual.versao,
        resultado: atual.resultado,
        origem: atual.origem,
        fonte: { ...atual.fonte },
        consultadoEm: atual.consultadoEm,
        alcance: atual.alcance,
        ...(atual.motivo ? { motivo: atual.motivo } : {}),
        ...(atual.limitacao ? { limitacao: atual.limitacao } : {}),
        ...(atual.proximaProvidencia ? { proximaProvidencia: atual.proximaProvidencia } : {}),
        ...(atual.acaoId ? { acaoId: atual.acaoId } : {}),
        evidencias: atual.evidencias.length,
      },
      precisaNovaVerificacao: precisa,
      ...(anterior
        ? {
            ultimaConclusiva: {
              versao: anterior.versao,
              resultado: anterior.resultado,
              consultadoEm: anterior.consultadoEm,
              alcance: anterior.alcance,
            },
          }
        : {}),
    };
  });
  return { id: a.id, imovel: { ...a.imovel }, atualizadoEm: a.atualizadoEm, verificacoes };
}

/** Cópia profunda (a foto da ficha nunca compartilha referência com o agregado). */
export const copiarAvaliacaoAmbiental = (a: AvaliacaoAmbiental): AvaliacaoAmbiental => ({
  ...a,
  imovel: { ...a.imovel },
  registros: a.registros.map((r) => ({
    ...r,
    fonte: { ...r.fonte },
    evidencias: r.evidencias.map((e) => ({ ...e })),
  })),
});

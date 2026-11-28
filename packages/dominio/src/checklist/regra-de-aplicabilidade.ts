import type { AtividadeProdutiva, TipoDePosse } from '../ficha/dados-cadastrais';
import { ATIVIDADES_PRODUTIVAS, TIPOS_DE_POSSE } from '../ficha/dados-cadastrais';
import { falhar, normalizarLinhaDeCredito } from './validacoes';

/** O que se sabe da ficha para decidir quais exigências valem para ela. */
export interface PerfilDaFicha {
  uf: string;
  municipio: string;
  tipoDePosse?: TipoDePosse;
  atividades: readonly AtividadeProdutiva[];
  areaHectares?: number;
  /** Identificador em kebab-case, ex.: `pronaf-custeio`. */
  linhaDeCredito?: string;
}

/**
 * Regra de aplicabilidade de um requisito. Todos os critérios informados precisam ser atendidos (E);
 * dentro de cada lista basta um valor (OU). Critério sem dado no perfil não é atendido: na dúvida
 * a exigência não entra sozinha (o intermediário pode acrescentá-la à mão).
 * A faixa de área é [mínima, máxima): a mínima entra, a máxima não, para faixas vizinhas não se sobreporem.
 */
export interface RegraDeAplicabilidade {
  readonly tiposDePosse?: readonly TipoDePosse[];
  readonly atividades?: readonly AtividadeProdutiva[];
  readonly ufs?: readonly string[];
  readonly municipios?: readonly string[];
  readonly areaMinimaHectares?: number;
  readonly areaMaximaHectares?: number;
  readonly linhasDeCredito?: readonly string[];
}

/** Forma de comparar município: sem acento, sem diferença de caixa. */
export const normalizarMunicipio = (m: string): string =>
  m.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

const lista = <T>(nome: string, valores: readonly T[] | undefined, valido: (v: T) => T) => {
  if (valores === undefined) return undefined;
  if (valores.length === 0) {
    return falhar('REGRA_INVALIDA', `Critério ${nome} não pode ser uma lista vazia`);
  }
  return [...new Set(valores.map(valido))];
};

/** Valida e normaliza uma regra vinda de fora. Regra sem nenhum critério é recusada. */
export function criarRegra(entrada: RegraDeAplicabilidade): RegraDeAplicabilidade {
  const tiposDePosse = lista('tiposDePosse', entrada.tiposDePosse, (t) =>
    TIPOS_DE_POSSE.includes(t) ? t : falhar('TIPO_DE_POSSE_INVALIDO', 'Tipo de posse inválido'),
  );
  const atividades = lista('atividades', entrada.atividades, (a) =>
    ATIVIDADES_PRODUTIVAS.includes(a)
      ? a
      : falhar('ATIVIDADE_INVALIDA', `Atividade inválida: ${a}`),
  );
  const ufs = lista('ufs', entrada.ufs, (u) => {
    const uf = u.trim().toUpperCase();
    return /^[A-Z]{2}$/.test(uf) ? uf : falhar('UF_INVALIDA', 'UF deve ter duas letras');
  });
  const municipios = lista('municipios', entrada.municipios, (m) =>
    normalizarMunicipio(m) ? m.trim() : falhar('REGRA_INVALIDA', 'Município não pode ser vazio'),
  );
  const linhasDeCredito = lista(
    'linhasDeCredito',
    entrada.linhasDeCredito,
    normalizarLinhaDeCredito,
  );

  const { areaMinimaHectares: min, areaMaximaHectares: max } = entrada;
  for (const a of [min, max]) {
    if (a !== undefined && !(Number.isFinite(a) && a >= 0)) {
      falhar('FAIXA_DE_AREA_INVALIDA', 'Faixa de área não pode ser negativa');
    }
  }
  if (min !== undefined && max !== undefined && min >= max) {
    falhar('FAIXA_DE_AREA_INVALIDA', 'A área mínima deve ser menor que a máxima');
  }

  const regra: RegraDeAplicabilidade = {
    ...(tiposDePosse ? { tiposDePosse } : {}),
    ...(atividades ? { atividades } : {}),
    ...(ufs ? { ufs } : {}),
    ...(municipios ? { municipios } : {}),
    ...(min !== undefined ? { areaMinimaHectares: min } : {}),
    ...(max !== undefined ? { areaMaximaHectares: max } : {}),
    ...(linhasDeCredito ? { linhasDeCredito } : {}),
  };
  if (Object.keys(regra).length === 0) {
    falhar('REGRA_INVALIDA', 'Regra precisa de ao menos um critério');
  }
  return regra;
}

/** A regra vale para o perfil? (todos os critérios informados atendidos) */
export function regraAplica(regra: RegraDeAplicabilidade, perfil: PerfilDaFicha): boolean {
  if (
    regra.tiposDePosse &&
    !(perfil.tipoDePosse && regra.tiposDePosse.includes(perfil.tipoDePosse))
  ) {
    return false;
  }
  if (regra.atividades && !perfil.atividades.some((a) => regra.atividades!.includes(a))) {
    return false;
  }
  if (regra.ufs && !regra.ufs.includes(perfil.uf.toUpperCase())) return false;
  if (
    regra.municipios &&
    !regra.municipios.map(normalizarMunicipio).includes(normalizarMunicipio(perfil.municipio))
  ) {
    return false;
  }
  if (regra.areaMinimaHectares !== undefined || regra.areaMaximaHectares !== undefined) {
    const area = perfil.areaHectares;
    if (area === undefined) return false;
    if (regra.areaMinimaHectares !== undefined && area < regra.areaMinimaHectares) return false;
    if (regra.areaMaximaHectares !== undefined && area >= regra.areaMaximaHectares) return false;
  }
  if (
    regra.linhasDeCredito &&
    !(perfil.linhaDeCredito && regra.linhasDeCredito.includes(perfil.linhaDeCredito))
  ) {
    return false;
  }
  return true;
}

/** Sem regras o requisito vale para todas as fichas do modelo; com regras, basta uma valer (OU). */
export const regrasAplicam = (regras: readonly RegraDeAplicabilidade[], perfil: PerfilDaFicha) =>
  regras.length === 0 || regras.some((r) => regraAplica(r, perfil));

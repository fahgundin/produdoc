import type {
  EntradaDoValidador,
  ResultadoDoValidador,
  ValidadorDeCadastro,
} from '@produdoc/aplicacao';
import type { ItemDoRelatorio, TipoDePosse } from '@produdoc/dominio';

export const IDENTIFICACAO_DAS_REGRAS = 'regras-v1';

/** Minúsculas e sem acento, para casar as expressões. */
const plano = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const TAMANHO_DO_TRECHO = 200;
const trecho = (fala: string) => `"${fala.trim().slice(0, TAMANHO_DO_TRECHO)}"`;

/** Como o agricultor costuma dizer cada tipo de posse. "Não arrendo" (negação) não conta. */
const EXPRESSOES_DE_POSSE: readonly [TipoDePosse, RegExp][] = [
  ['arrendada', /(?<!(?:nao|nunca) )\b(arrend\w*|alug\w*)\b/],
  ['parceria', /(?<!(?:nao|nunca) )\b(parceria|meeir[oa]|terra a meia)\b/],
  ['comodato', /(?<!(?:nao|nunca) )\b(comodato|emprestad[ao])\b/],
  [
    'propria',
    /\b(terra propria|propriedade propria|minha propria terra|terra e minha|sou (?:dono|dona|proprietari[oa]))\b/,
  ],
  ['assentamento', /\b(assentamento|assentad[oa])\b/],
];

const HECTARES = /(\d+(?:[.,]\d+)?)\s*(?:hectares?|ha)\b/g;
/** Diferença aceita entre a área dita e a registrada (fala é aproximada). */
const TOLERANCIA_DA_AREA = 0.1;

function itemDePosse(entrada: EntradaDoValidador): ItemDoRelatorio | undefined {
  const registrada = entrada.campos.tipoDePosse?.valor;
  if (!registrada) return undefined;
  const citadas = new Map<TipoDePosse, string>();
  for (const fala of entrada.falas) {
    for (const [tipo, expressao] of EXPRESSOES_DE_POSSE) {
      if (!citadas.has(tipo) && expressao.test(plano(fala))) citadas.set(tipo, trecho(fala));
    }
  }
  const tipos = [...citadas.keys()];
  if (tipos.length > 1) {
    return {
      assunto: 'tipoDePosse',
      situacao: 'perguntar-ao-agricultor',
      justificativa: `As falas citam mais de um tipo de posse (${tipos.join(', ')}); registrado: ${registrada}.`,
      evidencia: [...citadas.values()].join(' / '),
      origem: 'agente',
    };
  }
  const [dita] = tipos;
  if (dita && dita !== registrada) {
    return {
      assunto: 'tipoDePosse',
      situacao: 'inconsistente',
      justificativa: `A fala sugere posse ${dita}, mas o tipo de posse registrado é ${registrada}.`,
      evidencia: citadas.get(dita)!,
      origem: 'agente',
    };
  }
  return undefined;
}

function itemDeArea(entrada: EntradaDoValidador): ItemDoRelatorio | undefined {
  const registrada = entrada.campos.areaHectares?.valor;
  if (!registrada || registrada <= 0) return undefined;
  const ditas: { valor: number; fala: string }[] = [];
  for (const fala of entrada.falas) {
    for (const m of plano(fala).matchAll(HECTARES)) {
      ditas.push({ valor: Number(m[1]!.replace(',', '.')), fala });
    }
  }
  if (ditas.length === 0) return undefined;
  const confere = ditas.some(
    (d) => Math.abs(d.valor - registrada) / registrada <= TOLERANCIA_DA_AREA,
  );
  if (confere) return undefined;
  const ultima = ditas.at(-1)!;
  return {
    assunto: 'areaHectares',
    situacao: 'inconsistente',
    justificativa: `A fala cita ${ultima.valor} hectares, mas a área registrada é ${registrada} hectares.`,
    evidencia: trecho(ultima.fala),
    origem: 'agente',
  };
}

/**
 * Validador padrão: lê as falas do agricultor com expressões em português e compara com o que está
 * registrado (tipo de posse e área). Determinístico, sem rede, usado nos testes. Só aponta
 * contradições: nunca altera dado nem diz ao agricultor o que fazer.
 */
export class ValidadorPorRegras implements ValidadorDeCadastro {
  async validar(entrada: EntradaDoValidador): Promise<ResultadoDoValidador> {
    const itens = [itemDePosse(entrada), itemDeArea(entrada)].filter(
      (i): i is ItemDoRelatorio => i !== undefined,
    );
    return { identificacao: IDENTIFICACAO_DAS_REGRAS, itens };
  }
}

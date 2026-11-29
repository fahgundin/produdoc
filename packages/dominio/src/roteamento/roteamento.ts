import { MUNICIPIOS_DE_MT, municipioDeMT, normalizarFala } from '../ficha/municipios-de-mt';
import type { Instituicao } from './instituicao';

/**
 * Por que a ficha foi para uma instituição (#27). Os três primeiros são automáticos, na ordem em que
 * são tentados; `reencaminhado` é o intermediário refazendo a atribuição.
 */
export const MOTIVOS_DA_ATRIBUICAO = ['convite', 'citacao', 'municipio', 'reencaminhado'] as const;
export type MotivoDaAtribuicao = (typeof MOTIVOS_DA_ATRIBUICAO)[number];

export interface Destino {
  instituicaoId: string;
  /** Usuário citado pelo agricultor; ausente quando o lead vai só para a instituição. */
  intermediarioId?: string;
}

export interface EntradaDoRoteamento {
  /** Código do QR de convite que chegou pelo WhatsApp. */
  codigoDeConvite?: string;
  /** O que o agricultor escreveu ou falou (transcrição), do mais antigo ao mais novo. */
  falas: readonly string[];
  /** Município da ficha; vazio quando ainda não se sabe. */
  municipio: string;
}

export type DecisaoDeRoteamento =
  | { tipo: 'atribuir'; motivo: Exclude<MotivoDaAtribuicao, 'reencaminhado'>; destino: Destino }
  /** Menção ambígua: o agricultor escolhe entre estas instituições. */
  | { tipo: 'perguntar'; candidatos: Destino[] }
  /** Nenhum critério decidiu: o lead fica na fila geral da UF, visível a todas as instituições. */
  | { tipo: 'fila-geral' };

/** Quantas opções cabem numa pergunta curta ao agricultor. */
export const MAXIMO_DE_OPCOES_NA_ESCOLHA = 5;

/** Fala sem acento, minúsculas, só letras, números e espaços simples, com espaço nas pontas. */
const palavras = (texto: string) =>
  ` ${normalizarFala(texto)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

const cita = (fala: string, termo: string) => {
  const t = palavras(termo);
  return t.trim().length > 0 && fala.includes(t);
};

/** Cada instituição citada uma vez, com a pessoa citada quando só uma dela foi lembrada. */
function citadas(falas: readonly string[], instituicoes: readonly Instituicao[]): Destino[] {
  const texto = falas.map(palavras).join(' ');
  const destinos: Destino[] = [];
  for (const inst of instituicoes) {
    const pessoas = inst.intermediarios.filter((p) =>
      [p.nome, ...p.apelidos].some((t) => cita(texto, t)),
    );
    const daInstituicao = [inst.nome, ...inst.apelidos].some((t) => cita(texto, t));
    if (!pessoas.length && !daInstituicao) continue;
    const usuarioId = pessoas.length === 1 ? pessoas[0]!.usuarioId : undefined;
    destinos.push({ instituicaoId: inst.id, ...(usuarioId ? { intermediarioId: usuarioId } : {}) });
  }
  return destinos;
}

/**
 * Ordem de decisão do roteamento (#27, documentada em docs/arquitetura/README.md):
 * 1. **convite**: o código do QR de uma instituição cadastrada;
 * 2. **citação**: a instituição (nome ou apelido) ou uma pessoa dela citada pelo agricultor. Com mais
 *    de uma citada, vale a única que atende no município da ficha; sem isso, o agricultor escolhe;
 * 3. **município**: a única instituição que atende no município da ficha;
 * 4. **fila geral** da UF. Duas ou mais instituições no mesmo município também caem aqui: não há
 *    critério para preferir uma delas sem a família dizer.
 */
export function decidirRoteamento(
  entrada: EntradaDoRoteamento,
  instituicoes: readonly Instituicao[],
): DecisaoDeRoteamento {
  const convidou = entrada.codigoDeConvite
    ? instituicoes.find((i) => i.codigoDeConvite === entrada.codigoDeConvite)
    : undefined;
  if (convidou) {
    return { tipo: 'atribuir', motivo: 'convite', destino: { instituicaoId: convidou.id } };
  }

  const porId = new Map(instituicoes.map((i) => [i.id, i]));
  const citados = citadas(entrada.falas, instituicoes);
  if (citados.length === 1) return { tipo: 'atribuir', motivo: 'citacao', destino: citados[0]! };
  if (citados.length > 1) {
    const daqui = entrada.municipio
      ? citados.filter((d) => porId.get(d.instituicaoId)!.atendeEm(entrada.municipio))
      : [];
    if (daqui.length === 1) return { tipo: 'atribuir', motivo: 'citacao', destino: daqui[0]! };
    const candidatos = (daqui.length ? daqui : citados).slice(0, MAXIMO_DE_OPCOES_NA_ESCOLHA);
    return { tipo: 'perguntar', candidatos };
  }

  const locais = entrada.municipio ? instituicoes.filter((i) => i.atendeEm(entrada.municipio)) : [];
  if (locais.length === 1) {
    return { tipo: 'atribuir', motivo: 'municipio', destino: { instituicaoId: locais[0]!.id } };
  }
  return { tipo: 'fila-geral' };
}

/** Do mais longo ao mais curto: "Nova Santa Helena" casa antes de "Santa Helena" se houvesse. */
const MUNICIPIOS_PELO_TAMANHO = [...MUNICIPIOS_DE_MT]
  .map((m) => ({ oficial: m, fala: palavras(m).trim() }))
  .sort((a, b) => b.fala.length - a.fala.length);

/** A pessoa fala de onde ela mesma mora ("moro em", "sou de", "aqui em", "cidade de"). */
const DE_ONDE_MORA =
  / (moro|moramos|mora|morando|sou|somos|vivo|vivemos|resido|residimos|fico|ficamos|aqui|municipio|cidade) /;
/** Fala de outra pessoa ou de outro tempo: não diz onde a família mora agora. */
const OUTRA_PESSOA_OU_OUTRO_TEMPO =
  / (nao|vizinh\w*|morava|morei|morou|filh[oa]s?|irmaos?|irmas?|parentes?|cunhad[oa]s?|sogr[oa]s?|primos?|primas?|tios?|tias?) /;
const PREPOSICAO = '(?:em|de|no|na|do|da|pra|para)';

/**
 * O município de MT onde a família diz morar, no nome oficial, ou `undefined`.
 * Só vale com a preposição ("em Poconé", "de Cáceres") numa frase sobre onde a própria família mora,
 * e sem citar outra pessoa ("meu filho mora em") nem o passado ("morava em"). Mais de um município
 * na fala: não decide. Regra simples e determinística, sem IA (#27).
 */
export function municipioCitado(texto: string): string | undefined {
  const achados = new Set<string>();
  for (const oracao of texto.split(/[.,;:!?\n]+|\bmas\b/i)) {
    let resto = palavras(oracao);
    if (!DE_ONDE_MORA.test(resto) || OUTRA_PESSOA_OU_OUTRO_TEMPO.test(resto)) continue;
    for (const { oficial, fala } of MUNICIPIOS_PELO_TAMANHO) {
      const m = new RegExp(` ${PREPOSICAO} (${fala}) `).exec(resto);
      if (!m) continue;
      achados.add(oficial);
      // Some com o trecho para um nome contido em outro não contar de novo.
      resto = resto.replace(m[0], ' ');
    }
  }
  if (achados.size !== 1) return undefined;
  return municipioDeMT([...achados][0]!);
}

/**
 * Qual das opções da pergunta (#27) a resposta do agricultor escolheu, pelo nome e não pelo número:
 * vale o nome completo de uma só; depois, o município de uma só ("a de Cáceres"); por fim, a única
 * citada pelo nome, apelido ou pessoa. Sem uma só, `undefined`.
 */
export function opcaoNaResposta(
  resposta: string,
  opcoes: readonly Instituicao[],
): Instituicao | undefined {
  const fala = palavras(resposta);
  const unica = (achadas: readonly Instituicao[]) =>
    achadas.length === 1 ? achadas[0] : undefined;
  const decisao = decidirRoteamento({ falas: [resposta], municipio: '' }, opcoes);
  return (
    unica(opcoes.filter((o) => cita(fala, o.nome))) ??
    unica(opcoes.filter((o) => o.municipios.some((m) => cita(fala, m)))) ??
    (decisao.tipo === 'atribuir'
      ? opcoes.find((o) => o.id === decisao.destino.instituicaoId)
      : undefined)
  );
}

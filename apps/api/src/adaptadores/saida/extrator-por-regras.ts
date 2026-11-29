import type { ExtratorDeDados, ResultadoDaExtracao, SugestaoDeCampo } from '@produdoc/aplicacao';
import type {
  AtividadeProdutiva,
  EntradaDoCampo,
  EntradaMembro,
  NomeDoCampo,
  Parentesco,
  TipoDePosse,
} from '@produdoc/dominio';

/**
 * Extrator determinístico (padrão e usado nos testes): reconhece, por expressões e listas em
 * português, o que o agricultor disse sobre área, posse, atividades, membros e comunidade.
 * Só sugere o que está escrito na fala; na dúvida, baixa a confiança (o caso de uso marca o campo para
 * o intermediário revisar). Renda não é extraída por regras: fica para o intermediário ou para o
 * extrator com modelo de linguagem.
 */

const ALTA = 0.9;
const MEDIA = 0.75;
const BAIXA = 0.55;
const CONTRADITORIA = 0.4;

interface Faixa {
  ini: number;
  fim: number;
}

/** Minúsculas e sem acento, preservando o tamanho (cada caractere vira um caractere). */
const semAcento = (texto: string): string =>
  Array.from(texto.normalize('NFC'), (c) => {
    const base = c.normalize('NFD').replace(/\p{M}/gu, '');
    return (base[0] ?? c).toLowerCase();
  }).join('');

/** Divide `texto` nas faixas entre os delimitadores (que ficam de fora). */
const dividir = (texto: string, delimitador: RegExp, dentro: Faixa): Faixa[] => {
  const faixas: Faixa[] = [];
  let ini = dentro.ini;
  const re = new RegExp(delimitador.source, 'g');
  re.lastIndex = dentro.ini;
  for (let m = re.exec(texto); m && m.index < dentro.fim; m = re.exec(texto)) {
    faixas.push({ ini, fim: m.index });
    ini = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex += 1;
  }
  faixas.push({ ini, fim: dentro.fim });
  return faixas.filter((f) => f.fim > f.ini);
};

const FIM_DE_FRASE = /[!?;\n]|\.(?!\d)/;
// "sem" e "não" valem só para a parte da frase onde estão: a quebra os deixa no começo da oração.
const FIM_DE_ORACAO = /,(?!\d)|\bmas\b|\be\s+(?=nao\b|sem\b)|(?=\bsem\b)/;

const NUMEROS: Record<string, number> = {
  um: 1,
  uma: 1,
  dois: 2,
  duas: 2,
  tres: 3,
  quatro: 4,
  cinco: 5,
  seis: 6,
  sete: 7,
  oito: 8,
  nove: 9,
  dez: 10,
  onze: 11,
  doze: 12,
  treze: 13,
  quatorze: 14,
  catorze: 14,
  quinze: 15,
  dezesseis: 16,
  dezessete: 17,
  dezoito: 18,
  dezenove: 19,
  vinte: 20,
  trinta: 30,
  quarenta: 40,
  cinquenta: 50,
  sessenta: 60,
  setenta: 70,
  oitenta: 80,
  noventa: 90,
  cem: 100,
  cento: 100,
  duzentos: 200,
  trezentos: 300,
  quatrocentos: 400,
  quinhentos: 500,
};
const PALAVRA_NUMERO = Object.keys(NUMEROS)
  .sort((a, b) => b.length - a.length)
  .join('|');
const NUMERO_DIGITOS = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?`;
const NUMERO_EXTENSO = String.raw`(?:${PALAVRA_NUMERO})(?:\s+e\s+(?:${PALAVRA_NUMERO}))*`;
const AREA = new RegExp(
  String.raw`\b(?:(meio)\s+hectare\b|(${NUMERO_DIGITOS}|${NUMERO_EXTENSO})\s*(hectares?|ha)\b(\s+e\s+meio\b)?)`,
  'g',
);
const APROXIMADO =
  /\b(uns|umas|mais ou menos|quase|cerca de|aproximadamente|acho que|talvez|por volta de)\s*$/;

const lerNumero = (bruto: string): number => {
  if (/^\d/.test(bruto)) {
    const limpo = /^\d{1,3}(\.\d{3})+/.test(bruto) ? bruto.replace(/\./g, '') : bruto;
    return Number(limpo.replace(',', '.'));
  }
  return bruto.split(/\s+e\s+/).reduce((soma, palavra) => soma + (NUMEROS[palavra.trim()] ?? 0), 0);
};

const POSSE: {
  tipo: TipoDePosse;
  re: RegExp;
  confianca: number;
  ignoraNegacao?: boolean;
  exigeTerra?: boolean;
}[] = [
  { tipo: 'propria', re: /\bpropri[ao]s?\b/, confianca: ALTA, exigeTerra: true },
  {
    tipo: 'propria',
    re: /\b(terra|sitio|chacara|area|propriedade|roca)\s+(e\s+)?minha\b|\bsou\s+(dono|dona|proprietari[oa])\b/,
    confianca: ALTA,
  },
  {
    tipo: 'arrendada',
    re: /\barrend\w*|\b(terra|sitio|chacara|pasto|area)\s+alugad[ao]s?\b/,
    confianca: ALTA,
  },
  { tipo: 'parceria', re: /\bparceria\b|\bparceir[oa]\b|\b(de|na)\s+meia\b/, confianca: ALTA },
  { tipo: 'comodato', re: /\bcomodato\b|\bemprestad[ao]s?\b|\bcedid[ao]s?\b/, confianca: ALTA },
  {
    tipo: 'assentamento',
    re: /\bassentamento\b|\bassentad[oa]s?\b|\breforma agraria\b/,
    confianca: ALTA,
  },
  { tipo: 'posse', re: /\bposse\b|\bposseir[oa]s?\b/, confianca: MEDIA },
  {
    tipo: 'posse',
    re: /\bsem\s+(escritura|titulo|documento da terra)\b/,
    confianca: MEDIA,
    ignoraNegacao: true,
  },
];

const ATIVIDADES: { atividade: AtividadeProdutiva; re: RegExp }[] = [
  { atividade: 'pecuaria-de-leite', re: /\b(leite|leiteir[ao]s?|ordenh\w*)\b/ },
  {
    atividade: 'pecuaria-de-corte',
    re: /\b(gado de corte|boi|bois|boiada|bezerr\w+|engorda\w*|novilh\w+)\b/,
  },
  {
    atividade: 'avicultura',
    re: /\b(galinh\w+|frangos?|ovos?|aves?|pintinhos?|galos?|granja)\b/,
  },
  { atividade: 'suinocultura', re: /\b(porcos?|porcas?|suin\w+|leit(ao|oes)|capados?)\b/ },
  { atividade: 'piscicultura', re: /\b(peix\w+|tilapias?|tambaqui|piscicultura)\b/ },
  { atividade: 'apicultura', re: /\b(mel|abelhas?|apiario|apicultura|colmeias?)\b/ },
  {
    atividade: 'horticultura',
    re: /\b(hortas?|hortalic\w+|verduras?|alface|couve|cheiro verde)\b/,
  },
  {
    atividade: 'fruticultura',
    re: /\b(fruta\w*|pomar|laranj\w+|limao|limoes|mangas?|mamao|goiaba|abacaxi|bananas?|bananeiras?|maracuja)\b/,
  },
  {
    atividade: 'lavoura-temporaria',
    re: /\b(milho|mandioca|macaxeira|soja|arroz|feijao|algodao|sorgo|cana|roca|rocado|lavoura)\b/,
  },
  {
    atividade: 'lavoura-permanente',
    re: /\b(cafe(?!\s+(da|de|com|preto|coado))|cafezal|cacau|seringueira|guarana|pimenta do reino|palmito)\b/,
  },
  {
    atividade: 'extrativismo',
    re: /\b(castanha\w*|babacu|pequi|baru|extrativ\w+|coleto|coleta)\b/,
  },
  {
    atividade: 'agroindustria',
    re: /\b(queijo\w*|doces? caseiros?|farinha|rapadura|agroindustria|beneficiamento|polpa)\b/,
  },
];
const GADO_SEM_FINALIDADE = /\bgado\b/;
/**
 * O que a oração diz sobre quem fala. Só afirmação do próprio agricultor, no presente, entra com
 * confiança alta; negação, terceiros e intenção são ignorados; passado entra com confiança baixa.
 */
const NEGA = /\bnao\b|\bnunca\b|\bjamais\b|\bsem\b|\bparei de\b|\bdeixei de\b/;
const TERCEIRO =
  /\b(vizinh[oa]s?|compadre|comadre|sogr[oa]|irmao|irma|tio|tia|primo|prima|cunhad[oa]|amig[oa]|ele|ela|eles|elas|dele|dela)\b|\b(do|da)\s+(meu|minha)\b/;
const INTENCAO =
  /\b(quero|queria|pretendo|vou|gostaria|querendo|planejo|planejamos|penso em|pensei em|ano que vem|proximo ano)\b/;
const PASSADO =
  /\b(morava|morei|tinha|tive|criava|plantava|tirava|fazia|era|antigamente|antes|criei|plantei|fui)\b/;
const VERBO_1P =
  /\b(tenho|temos|planto|plantamos|crio|criamos|produzo|produzimos|tiro|tiramos|faco|fazemos|moro|moramos|trabalho|trabalhamos|arrendo|vendo|colho|coleto|cuido|sou|somos)\b/;
const COMPRA_OU_CONSUMO = /\b(compro|comprei|comprar|compra|tomo|bebo|mercado)\b/;

type Leitura = 'ignorar' | 'baixa' | 'alta';
const ler = (
  oracao: string,
  opcoes: {
    ignoraNegacao?: boolean;
    tambemAlta?: RegExp;
    terceiroVaiParaRevisao?: boolean;
  } = {},
): Leitura => {
  if (!opcoes.ignoraNegacao && NEGA.test(oracao)) return 'ignorar';
  if (INTENCAO.test(oracao) || COMPRA_OU_CONSUMO.test(oracao)) return 'ignorar';
  if (TERCEIRO.test(oracao)) {
    // "arrendo a terra de um vizinho": fala dele, mas citando outra pessoa. Só com revisão.
    return VERBO_1P.test(oracao) || opcoes.terceiroVaiParaRevisao ? 'baixa' : 'ignorar';
  }
  if (PASSADO.test(oracao)) return 'baixa';
  return VERBO_1P.test(oracao) || opcoes.tambemAlta?.test(oracao) ? 'alta' : 'baixa';
};
const TERRA = /\b(terra|terras|sitio|chacara|area|propriedade|roca|lote|pasto|fazenda)\b/;
const COISA_QUE_NAO_E_TERRA =
  /\b(casa|moto|carro|cidade|bicicleta|moradia|caminhonete|carroca|trator)\b/;
const NOMES_QUE_NAO_SAO_DE_PESSOA = new Set([
  'Dona',
  'Seu',
  'Dom',
  'Sr',
  'Sra',
  'Deus',
  'Jesus',
  'Senhor',
  'Senhora',
  'Nossa',
  'Santo',
]);

const oracaoEm = (plano: string, oracoes: Faixa[], indice: number): string => {
  const o = oracoes.find((x) => indice >= x.ini && indice < x.fim);
  return o ? plano.slice(o.ini, o.fim) : '';
};

const NAO_SEI = /\bnao\s+(sei|lembro|me lembro|tenho ideia|conheco)\b|\bsei\b[^,]*\bnao\s*$/;
const ASSUNTO_DO_CAMPO: Record<NomeDoCampo, RegExp> = {
  areaHectares: /\b(hectares?|ha|tamanho|area|alqueires?|quanto tem)\b/,
  tipoDePosse: /\b(propri[ao]s?|posse|arrend\w*|escritura|dono|documento da terra)\b/,
  atividades: /\b(plant\w+|cri\w+|atividade|produz\w*|produc\w*)\b/,
  rendaAnualEstimada: /\b(renda|ganho|ganha|faturamento|rende|recebo)\b/,
  membros: /\b(filhos?|familia|pessoas|moram|esposa|mulher|marido)\b/,
  comunidade: /\b(comunidade|onde moro|lugar)\b/,
  linhaDeCredito: /\b(pronaf|linha de credito)\b/,
  objetivo: /\b(objetivo|pretendo|financi\w+)\b/,
};

/** Quem fala quer ou precisa de algo, e diz o quê (#119). */
const QUER =
  /\b(quero|queria|queremos|pretendo|pretendemos|preciso|precisamos|precisando|gostaria|penso em|pensando em|sonho em)\b/;
const O_QUE_FAZER =
  /\b(comprar|fazer|construir|investir|financiar|financiamento|aumentar|ampliar|melhorar|plantar|criar|furar|reformar|montar|cercar|irrigar)\b/;
/** Pedido sobre cadastro ou documento é atendimento, não objetivo do crédito. */
const ASSUNTO_DE_ATENDIMENTO = /\b(car|caf|cadastro|documentos?|cpf|rg|cnh|escritura|ficha)\b/;
const TAMANHO_MAXIMO_DO_OBJETIVO = 500;

const PARENTES = new RegExp(
  String.raw`\b(minha\s+(?:esposa|mulher|filha|m[aã]e)|meu\s+(?:marido|esposo|filho|pai))\s+(?:chamad[oa]\s+|de nome\s+)?(?:(?:Dona|Seu|Dom|Sr|Sra|Senhor|Senhora)\.?\s+)?(\p{L}+)`,
  'giu',
);
const PARENTESCO_DE = (relacao: string): Parentesco => {
  const r = semAcento(relacao);
  if (/esposa|mulher|marido|esposo/.test(r)) return 'conjuge';
  if (/filh/.test(r)) return 'filho-ou-filha';
  return 'pai-ou-mae';
};

const COMUNIDADE =
  /\b[Cc]omunidade\s+(?:d[aeo]s?\s+)?(\p{Lu}[\p{L}'-]*(?:\s+(?:d[aeo]s?\s+)?\p{Lu}[\p{L}'-]*)*)/u;

const sugerir = <C extends NomeDoCampo>(
  campo: C,
  valor: EntradaDoCampo[C],
  confianca: number,
  trecho: string,
): SugestaoDeCampo => ({ campo, valor, confianca, trecho }) as SugestaoDeCampo;

const SO_A_AREA = new RegExp(
  String.raw`^(?:(?:e|sao|tenho|temos|da|tem)\s+)?((?:uns|umas|mais ou menos|quase|cerca de|acho que)\s+)?(${NUMERO_DIGITOS}|${NUMERO_EXTENSO})(?:\s+(?:hectares?|ha))?[\s.!]*$`,
);
const E_MINHA = /^(?:e\s+)?(?:minha|nossa|propria|e minha mesmo|minha mesmo)[\s.!]*$/;
const NAO_E_RESPOSTA =
  /^(oi|ola|bom dia|boa tarde|boa noite|obrigad[oa]|sim|nao|ok|ta|certo|beleza|blz|ajuda|oxe|como assim)\b/;
const INICIO_DE_LUGAR =
  /^(?:(?:é|e|fica|moro|moramos|nós moramos|na|no|em|a|o|comunidade|da|do|de)\s+)+/iu;
const SO_NOME_DE_LUGAR = /^[\p{L}\d'’ -]{3,60}$/u;

/** A resposta curta à pergunta que acabou de ser feita (#12). Na dúvida, não sugere. */
function respostaCurta(
  campo: NomeDoCampo,
  original: string,
  plano: string,
): SugestaoDeCampo | undefined {
  const dito = original.replace(/[.!]+$/, '').trim();
  if (campo === 'areaHectares') {
    const m = SO_A_AREA.exec(plano);
    const valor = m ? lerNumero(m[2]!) : 0;
    return valor > 0 ? sugerir(campo, valor, m![1] ? BAIXA : ALTA, original) : undefined;
  }
  if (campo === 'tipoDePosse') {
    if (E_MINHA.test(plano)) return sugerir(campo, 'propria', ALTA, original);
    if (NEGA.test(plano)) return undefined;
    const tipos = new Set(POSSE.filter((r) => r.re.test(plano)).map((r) => r.tipo));
    return tipos.size === 1 ? sugerir(campo, [...tipos][0]!, MEDIA, original) : undefined;
  }
  if (NAO_E_RESPOSTA.test(plano) || original.includes('?')) return undefined;
  if (campo === 'atividades') {
    if (NEGA.test(plano)) return undefined;
    const achadas = ATIVIDADES.filter((a) => a.re.test(plano)).map((a) => a.atividade);
    return achadas.length ? sugerir(campo, achadas, MEDIA, original) : undefined;
  }
  if (campo === 'comunidade') {
    const lugar = dito.replace(INICIO_DE_LUGAR, '');
    if (NEGA.test(plano) || !SO_NOME_DE_LUGAR.test(lugar) || lugar.split(/\s+/).length > 6) {
      return undefined;
    }
    return sugerir(campo, lugar, MEDIA, original);
  }
  if (campo === 'objetivo') {
    if (ASSUNTO_DE_ATENDIMENTO.test(plano) || (NEGA.test(plano) && !O_QUE_FAZER.test(plano))) {
      return undefined;
    }
    if (dito.split(/\s+/).length < 2 && !O_QUE_FAZER.test(plano)) return undefined;
    return sugerir(campo, dito.slice(0, TAMANHO_MAXIMO_DO_OBJETIVO), MEDIA, original);
  }
  return undefined;
}

export class ExtratorPorRegras implements ExtratorDeDados {
  async extrair(
    transcricao: string,
    camposVazios: readonly NomeDoCampo[],
    perguntado?: NomeDoCampo,
  ): Promise<ResultadoDaExtracao> {
    const original = transcricao.normalize('NFC');
    const plano = semAcento(original);
    const tudo: Faixa = { ini: 0, fim: plano.length };
    const frases = dividir(plano, FIM_DE_FRASE, tudo);
    const oracoes = frases.flatMap((f) => dividir(plano, FIM_DE_ORACAO, f));

    // O que o agricultor disse não saber não pode alimentar valor nenhum.
    const naoSabe = new Set<NomeDoCampo>();
    let bruto = plano;
    for (const o of oracoes) {
      const oracao = plano.slice(o.ini, o.fim);
      if (!NAO_SEI.test(oracao)) continue;
      for (const [campo, assunto] of Object.entries(ASSUNTO_DO_CAMPO) as [NomeDoCampo, RegExp][]) {
        if (assunto.test(oracao)) naoSabe.add(campo);
      }
      bruto = bruto.slice(0, o.ini) + ' '.repeat(o.fim - o.ini) + bruto.slice(o.fim);
    }

    const trechoEntre = (ini: number, fim: number): string => {
      const primeira = frases.find((f) => ini < f.fim) ?? frases[0] ?? tudo;
      const ultima = [...frases].reverse().find((f) => fim > f.ini) ?? primeira;
      return original.slice(primeira.ini, ultima.fim).trim();
    };

    const achadas: SugestaoDeCampo[] = [];
    const area = this.area(original, bruto, oracoes, trechoEntre);
    if (area) achadas.push(area);
    const posse = this.posse(bruto, oracoes, trechoEntre);
    if (posse) achadas.push(posse);
    const atividades = this.atividades(bruto, oracoes, trechoEntre);
    if (atividades) achadas.push(atividades);
    const membros = this.membros(original, bruto, trechoEntre);
    if (membros) achadas.push(membros);
    const comunidade = this.comunidade(original, bruto, oracoes, trechoEntre);
    if (comunidade) achadas.push(comunidade);

    const objetivo = this.objetivo(original, bruto, frases);
    if (objetivo) achadas.push(objetivo);

    if (perguntado && !achadas.some((s) => s.campo === perguntado)) {
      const curta = respostaCurta(perguntado, original.trim(), plano.trim());
      if (curta) achadas.push(curta);
    }

    const pedidos = new Set(camposVazios);
    return {
      // Campo que o agricultor disse não saber nunca vira sugestão.
      sugestoes: achadas.filter((s) => pedidos.has(s.campo) && !naoSabe.has(s.campo)),
      naoSabe: [...naoSabe].filter((c) => pedidos.has(c)),
    };
  }

  private area(
    original: string,
    plano: string,
    oracoes: Faixa[],
    trechoEntre: (i: number, f: number) => string,
  ) {
    const achados: { valor: number; ini: number; fim: number; confianca: number }[] = [];
    for (const m of plano.matchAll(AREA)) {
      const [todo, meio, numero, unidade, eMeio] = m;
      // "há" (verbo haver) vira "ha" sem acento: só é hectare se o original não tiver acento.
      const inicioDaUnidade = m.index + todo.length - (eMeio?.length ?? 0) - (unidade?.length ?? 0);
      if (unidade === 'ha' && /^há/i.test(original.slice(inicioDaUnidade, inicioDaUnidade + 2))) {
        continue;
      }
      const valor = meio ? 0.5 : lerNumero(numero!) + (eMeio ? 0.5 : 0);
      const antes = plano.slice(Math.max(0, m.index - 20), m.index);
      const leitura = ler(oracaoEm(plano, oracoes, m.index));
      if (leitura === 'ignorar') continue;
      achados.push({
        valor,
        ini: m.index,
        fim: m.index + todo.length,
        confianca: leitura === 'baixa' || APROXIMADO.test(antes) ? BAIXA : ALTA,
      });
    }
    const ultimo = achados.at(-1);
    if (!ultimo || !(ultimo.valor > 0)) return undefined;
    const distintos = new Set(achados.map((a) => a.valor)).size > 1;
    const confianca = distintos ? CONTRADITORIA : Math.min(...achados.map((a) => a.confianca));
    const primeiro = achados[0]!;
    return sugerir('areaHectares', ultimo.valor, confianca, trechoEntre(primeiro.ini, ultimo.fim));
  }

  private posse(plano: string, oracoes: Faixa[], trechoEntre: (i: number, f: number) => string) {
    const achados: { tipo: TipoDePosse; confianca: number; ini: number; fim: number }[] = [];
    for (const regra of POSSE) {
      const re = new RegExp(regra.re.source, 'g');
      for (const m of plano.matchAll(re)) {
        const oracao = oracaoEm(plano, oracoes, m.index);
        // "Própria" só é posse da terra: "minha própria casa" e "moto própria" não são.
        if (regra.exigeTerra && !TERRA.test(oracao) && COISA_QUE_NAO_E_TERRA.test(oracao)) continue;
        const leitura = ler(oracao, {
          ignoraNegacao: regra.ignoraNegacao ?? false,
          terceiroVaiParaRevisao: true,
          tambemAlta: /\b(terra|sitio|chacara|propriedade|area|roca)\b/,
        });
        if (leitura === 'ignorar') continue;
        achados.push({
          tipo: regra.tipo,
          confianca:
            leitura === 'baixa' || (regra.exigeTerra && !TERRA.test(oracao))
              ? BAIXA
              : regra.confianca,
          ini: m.index,
          fim: m.index + m[0].length,
        });
      }
    }
    if (achados.length === 0) return undefined;
    achados.sort((a, b) => a.ini - b.ini);
    const ultimo = achados.at(-1)!;
    const distintos = new Set(achados.map((a) => a.tipo)).size > 1;
    const confianca = distintos ? CONTRADITORIA : Math.min(...achados.map((a) => a.confianca));
    return sugerir('tipoDePosse', ultimo.tipo, confianca, trechoEntre(achados[0]!.ini, ultimo.fim));
  }

  private atividades(
    plano: string,
    oracoes: Faixa[],
    trechoEntre: (i: number, f: number) => string,
  ) {
    const achadas = new Map<AtividadeProdutiva, number>();
    let ini = Infinity;
    let fim = 0;
    const marcar = (a: AtividadeProdutiva, confianca: number, de: number, ate: number) => {
      achadas.set(a, Math.min(achadas.get(a) ?? 1, confianca));
      ini = Math.min(ini, de);
      fim = Math.max(fim, ate);
    };
    for (const o of oracoes) {
      const oracao = plano.slice(o.ini, o.fim);
      const leitura = ler(oracao);
      if (leitura === 'ignorar') continue;
      const confiancaDaOracao = leitura === 'baixa' ? BAIXA : ALTA;
      let especifica = false;
      for (const { atividade, re } of ATIVIDADES) {
        const m = re.exec(oracao);
        if (!m) continue;
        especifica = true;
        marcar(atividade, confiancaDaOracao, o.ini + m.index, o.ini + m.index + m[0].length);
      }
      const gado = GADO_SEM_FINALIDADE.exec(oracao);
      if (gado && !especifica) {
        marcar('pecuaria-de-corte', BAIXA, o.ini + gado.index, o.ini + gado.index + 4);
      }
    }
    if (achadas.size === 0) return undefined;
    return sugerir(
      'atividades',
      [...achadas.keys()],
      Math.min(...achadas.values()),
      trechoEntre(ini, fim),
    );
  }

  private objetivo(original: string, bruto: string, frases: Faixa[]) {
    for (const f of frases) {
      const frase = bruto.slice(f.ini, f.fim);
      if (!QUER.test(frase) || !O_QUE_FAZER.test(frase)) continue;
      if (NEGA.test(frase) || TERCEIRO.test(frase) || ASSUNTO_DE_ATENDIMENTO.test(frase)) continue;
      const dito = original.slice(f.ini, f.fim).trim().slice(0, TAMANHO_MAXIMO_DO_OBJETIVO);
      return sugerir('objetivo', dito, MEDIA, dito);
    }
    return undefined;
  }

  private membros(original: string, bruto: string, trechoEntre: (i: number, f: number) => string) {
    const membros: EntradaMembro[] = [];
    let ini = Infinity;
    let fim = 0;
    for (const m of original.matchAll(PARENTES)) {
      const nome = m[2]!;
      // Fala "não sei" apagada em `bruto`: não lê parente de dentro dela.
      if (bruto.slice(m.index, m.index + m[0].length).trim() === '') continue;
      if (
        !/^\p{Lu}/u.test(nome) ||
        NOMES_QUE_NAO_SAO_DE_PESSOA.has(nome) ||
        membros.some((x) => x.nome === nome)
      )
        continue;
      membros.push({ nome, parentesco: PARENTESCO_DE(m[1]!) });
      ini = Math.min(ini, m.index);
      fim = Math.max(fim, m.index + m[0].length);
    }
    if (membros.length === 0) return undefined;
    // Só os nomes saem da fala: sem idade nem CPF, o intermediário completa. Por isso, confiança baixa.
    return sugerir('membros', membros, BAIXA, trechoEntre(ini, fim));
  }

  private comunidade(
    original: string,
    bruto: string,
    oracoes: Faixa[],
    trechoEntre: (i: number, f: number) => string,
  ) {
    const m = COMUNIDADE.exec(original);
    if (!m || bruto.slice(m.index, m.index + m[0].length).trim() === '') return undefined;
    const leitura = ler(oracaoEm(bruto, oracoes, m.index));
    if (leitura === 'ignorar') return undefined;
    const confianca = leitura === 'baixa' ? BAIXA : MEDIA + 0.05;
    return sugerir('comunidade', m[1]!, confianca, trechoEntre(m.index, m.index + m[0].length));
  }
}

import { Cpf } from '../compartilhado/cpf';
import {
  NOMES_DOS_CAMPOS,
  type FotoDosDadosCadastrais,
  type NomeDoCampo,
} from './dados-cadastrais';
import type { FotoDoChecklist } from '../checklist/checklist-da-ficha';
import { ehMunicipioDeMT } from './municipios-de-mt';

/**
 * Relatório de validação do cadastro (#26): o que a ficha tem, o que falta, o que não fecha e o que
 * precisa ser perguntado de novo ao agricultor. É só um laudo: não altera dados, não confirma campo
 * e não orienta o agricultor. Quem decide é o intermediário (ou o agricultor, na devolutiva).
 */
export const SITUACOES_DO_ITEM = [
  'ok',
  'faltando',
  'inconsistente',
  'perguntar-ao-agricultor',
] as const;
export type SituacaoDoItem = (typeof SITUACOES_DO_ITEM)[number];

/** Sobre o que é o item: um campo cadastral ou um dos assuntos de fora dos campos. */
export const ASSUNTOS_DO_ITEM = [
  ...NOMES_DOS_CAMPOS,
  'municipio',
  'cpf',
  'documentos',
  'geral',
] as const;
export type AssuntoDoItem = (typeof ASSUNTOS_DO_ITEM)[number];

/** `verificacao`: regra determinística do sistema. `agente`: validador (regras de leitura ou IA). */
export const ORIGENS_DO_ITEM = ['verificacao', 'agente'] as const;
export type OrigemDoItem = (typeof ORIGENS_DO_ITEM)[number];

export interface ItemDoRelatorio {
  assunto: AssuntoDoItem;
  situacao: SituacaoDoItem;
  /** Por que o item está nessa situação, em uma frase. */
  justificativa: string;
  /** O dado ou o trecho da fala que sustenta a justificativa. Nunca traz CPF nem telefone. */
  evidencia: string;
  origem: OrigemDoItem;
}

/** `pronto`: tudo `ok`. `precisa-de-atencao`: algum item pede olhar do intermediário. */
export const INDICADORES_DE_VALIDACAO = ['pronto', 'precisa-de-atencao'] as const;
export type IndicadorDeValidacao = (typeof INDICADORES_DE_VALIDACAO)[number];

export interface RelatorioDeValidacao {
  geradoEm: Date;
  indicador: IndicadorDeValidacao;
  /** Quem produziu os itens do agente (ex.: `regras-v1`, `claude-opus-5-5/validacao-de-cadastro-v1`). */
  validador: string;
  itens: ItemDoRelatorio[];
}

/** Campos sem os quais a validação nem começa: são o que o lead precisa ter para o intermediário. */
export const CAMPOS_MINIMOS: readonly NomeDoCampo[] = ['areaHectares', 'tipoDePosse', 'atividades'];

/** A ficha já tem os campos mínimos preenchidos (de qualquer origem)? */
export const temCamposMinimos = (dados: { campo(nome: NomeDoCampo): unknown }): boolean =>
  CAMPOS_MINIMOS.every((c) => dados.campo(c) !== undefined);

const cpfValido = (texto: string) => {
  try {
    Cpf.criar(texto);
    return true;
  } catch {
    return false;
  }
};

const ROTULO: Record<NomeDoCampo, string> = {
  linhaDeCredito: 'linha de crédito',
  objetivo: 'objetivo do crédito',
  comunidade: 'comunidade',
  areaHectares: 'área',
  tipoDePosse: 'tipo de posse',
  atividades: 'atividades',
  rendaAnualEstimada: 'renda',
  membros: 'membros da família',
};

type CampoDaFoto = NonNullable<FotoDosDadosCadastrais[NomeDoCampo]>;

const mostrar = (nome: NomeDoCampo, c: CampoDaFoto): string => {
  const v = c.valor as unknown;
  const dado =
    nome === 'areaHectares'
      ? `${String(v)} hectares`
      : nome === 'rendaAnualEstimada'
        ? `R$ ${String(v)} por ano`
        : nome === 'atividades'
          ? (v as string[]).join(', ')
          : nome === 'membros'
            ? `${(v as unknown[]).length} pessoa(s) citada(s)`
            : String(v);
  return `${dado} (origem: ${c.origem}; ${c.confirmacao})`;
};

const item = (
  assunto: AssuntoDoItem,
  situacao: SituacaoDoItem,
  justificativa: string,
  evidencia: string,
): ItemDoRelatorio => ({ assunto, situacao, justificativa, evidencia, origem: 'verificacao' });

const SEM_REGISTRO = 'Nenhum valor registrado';

function verificarCampo(
  nome: NomeDoCampo,
  foto: CadastroParaVerificar,
): ItemDoRelatorio | undefined {
  const c = foto.dadosCadastrais[nome] as CampoDaFoto | undefined;
  const obrigatorio = CAMPOS_MINIMOS.includes(nome);
  if (!c) {
    return obrigatorio
      ? item(nome, 'faltando', `Falta informar ${ROTULO[nome]}.`, SEM_REGISTRO)
      : undefined;
  }
  const evidencia = mostrar(nome, c);
  if (nome === 'areaHectares') {
    const area = c.valor as unknown as number;
    if (!Number.isFinite(area) || area <= 0) {
      return item(nome, 'inconsistente', 'A área precisa ser maior que zero.', evidencia);
    }
  }
  if (c.precisaRevisao && c.confirmacao === 'rascunho') {
    return item(
      nome,
      'perguntar-ao-agricultor',
      `O dado foi entendido com pouca confiança (${ROTULO[nome]}); vale confirmar com o agricultor.`,
      evidencia,
    );
  }
  return obrigatorio ? item(nome, 'ok', `${ROTULO[nome]} informada.`, evidencia) : undefined;
}

function verificarMunicipio(foto: CadastroParaVerificar): ItemDoRelatorio {
  const municipio = foto.municipio.trim();
  if (foto.uf.toUpperCase() !== 'MT') {
    return item('municipio', 'inconsistente', 'O MVP atende só Mato Grosso.', `UF: ${foto.uf}`);
  }
  if (!municipio) {
    return item('municipio', 'faltando', 'Falta o município da família.', SEM_REGISTRO);
  }
  if (!ehMunicipioDeMT(municipio)) {
    return item(
      'municipio',
      'inconsistente',
      'O município informado não consta entre os municípios de Mato Grosso.',
      `Município: ${municipio}`,
    );
  }
  return item('municipio', 'ok', 'Município de Mato Grosso.', `Município: ${municipio}/MT`);
}

/**
 * Verificações determinísticas: não dependem de agente nem de rede. Rodam sempre, antes dele.
 * Trabalham sobre a foto da ficha (texto puro): é assim que também se testa CPF inválido, que a ficha
 * viva já recusa na criação.
 */
export function verificacoesDeterministicas(foto: CadastroParaVerificar): ItemDoRelatorio[] {
  const itens: ItemDoRelatorio[] = [verificarMunicipio(foto)];

  if (foto.cpf) {
    itens.push(
      cpfValido(foto.cpf)
        ? item('cpf', 'ok', 'CPF com dígitos verificadores válidos.', 'CPF informado na ficha')
        : item(
            'cpf',
            'inconsistente',
            'O CPF informado não passa na conferência dos dígitos.',
            'CPF informado na ficha',
          ),
    );
  }

  for (const nome of NOMES_DOS_CAMPOS) {
    const i = verificarCampo(nome, foto);
    if (i) itens.push(i);
  }

  const membros = (foto.dadosCadastrais.membros?.valor ?? []) as { nome: string; cpf?: string }[];
  const invalidos = membros.filter((m) => m.cpf && !cpfValido(m.cpf)).length;
  if (invalidos > 0) {
    itens.push(
      item(
        'membros',
        'inconsistente',
        'O CPF de um membro da família não passa na conferência dos dígitos.',
        `${invalidos} membro(s) com CPF inválido`,
      ),
    );
  }

  for (const d of foto.checklist.itens.filter((x) => !x.dispensa && x.situacao === 'irregular')) {
    itens.push(
      item(
        'documentos',
        'inconsistente',
        `O documento "${d.id}" está marcado como irregular.`,
        d.observacao ?? 'Sem observação',
      ),
    );
  }
  return itens;
}

export const indicadorDe = (itens: readonly ItemDoRelatorio[]): IndicadorDeValidacao =>
  itens.every((i) => i.situacao === 'ok') ? 'pronto' : 'precisa-de-atencao';

/**
 * Junta as verificações e os itens do agente. O agente só acrescenta: nunca remove nem rebaixa uma
 * verificação. Um item `ok` das verificações cede lugar ao achado do agente sobre o mesmo assunto.
 */
export function montarRelatorio(
  verificacoes: readonly ItemDoRelatorio[],
  doAgente: readonly ItemDoRelatorio[],
  validador: string,
  geradoEm: Date,
): RelatorioDeValidacao {
  const comAchado = new Set(doAgente.filter((i) => i.situacao !== 'ok').map((i) => i.assunto));
  const itens = [
    ...verificacoes.filter((i) => !(i.situacao === 'ok' && comAchado.has(i.assunto))),
    ...doAgente,
  ];
  return { geradoEm, indicador: indicadorDe(itens), validador, itens };
}

/** O que as verificações leem da ficha. A foto da ficha (`FotoDaFicha`) serve como entrada. */
export interface CadastroParaVerificar {
  uf: string;
  municipio: string;
  cpf?: string;
  dadosCadastrais: FotoDosDadosCadastrais;
  checklist: FotoDoChecklist;
}

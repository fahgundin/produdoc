import type {
  Confirmacao,
  EntradaDoCampo,
  FichaFamilia,
  ItemDoRelatorio,
  NomeDoCampo,
  OrigemDoDado,
  Parentesco,
  SituacaoDeDocumento,
  TipoDeDocumento,
} from '@produdoc/dominio';

/** Um campo cadastral como o validador o enxerga. Sem a comunidade e sem nomes de pessoas. */
export type CamposParaValidar = {
  [C in Exclude<NomeDoCampo, 'membros' | 'comunidade'>]?: {
    valor: EntradaDoCampo[C];
    origem: OrigemDoDado;
    confirmacao: Confirmacao;
    precisaRevisao: boolean;
  };
};

export interface EntradaDoValidador {
  /** Município e UF da ficha. */
  municipio: string;
  uf: string;
  campos: CamposParaValidar;
  /** Dos membros da família só se sabe o parentesco e a idade: nomes e CPF ficam de fora. */
  membros: { parentesco: Parentesco; idade?: number }[];
  /** Situação de cada documento (sem as observações do intermediário). */
  documentos: { tipo: TipoDeDocumento; situacao: SituacaoDeDocumento }[];
  /** O que o agricultor escreveu ou falou, do mais antigo ao mais novo (CPF já mascarado). */
  falas: string[];
  /** O que as verificações determinísticas já concluíram: o validador não precisa repetir. */
  verificacoes: { assunto: ItemDoRelatorio['assunto']; situacao: ItemDoRelatorio['situacao'] }[];
  /**
   * A política (`PoliticaDeProvedorDeValidacao`) permite mandar esta ficha a um provedor externo?
   * Adaptador que usa rede só pode fazê-lo com `true`; com `false` valem só as regras locais.
   */
  podeUsarProvedorExterno: boolean;
}

export interface ResultadoDoValidador {
  /** Identifica quem produziu (ex.: `regras-v1`, `claude-opus-5-5/validacao-de-cadastro-v1`). */
  identificacao: string;
  /** Achados do validador. Cada um traz justificativa e a evidência (dado ou trecho da fala). */
  itens: ItemDoRelatorio[];
}

/**
 * Porta de saída: o agente validador do lead (#26). Lê a ficha e aponta lacunas e contradições,
 * principalmente entre o que o agricultor falou e o que está registrado.
 * Garante:
 * - só LÊ: não altera dado, não confirma campo e não orienta o agricultor; devolve achados;
 * - recebe só o necessário (`EntradaDoValidador`): nunca CPF, telefone, nome do responsável, nome
 *   ou CPF de membros, nem id da ficha;
 * - com `podeUsarProvedorExterno: false`, não usa rede;
 * - cada item traz justificativa e evidência; o caso de uso descarta o que vier fora do formato;
 * - falha lança exceção (o caso de uso segue só com as verificações determinísticas).
 * Nesta primeira versão a porta recebe os documentos fixos e os dados cadastrais; o checklist
 * cadastrável da ficha (#5) entra como um campo novo da entrada.
 */
export interface ValidadorDeCadastro {
  validar(entrada: EntradaDoValidador): Promise<ResultadoDoValidador>;
}

/**
 * Porta de entrada da regra de quando o validador pode usar provedor externo (decisão do dono, #26):
 * só com ficha fictícia até existir o consentimento do agricultor (#9).
 */
export interface PoliticaDeProvedorDeValidacao {
  provedorExternoPermitido(ficha: FichaFamilia): boolean;
}

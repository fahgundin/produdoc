/**
 * Documentos do MVP, na ordem em que destravam o crédito (camadas 1 a 4 do escopo, ver PROJETO.md).
 * A ordem deste array é regra de negócio: o próximo passo da família é o primeiro documento não resolvido.
 */
export const TIPOS_DE_DOCUMENTO = [
  'cpf',
  'identidade',
  'comprovante-residencia',
  'caf',
  'comprovante-terra',
  'car',
  'consulta-embargo',
] as const;

export type TipoDeDocumento = (typeof TIPOS_DE_DOCUMENTO)[number];

export const CAMADA_DO_DOCUMENTO: Record<TipoDeDocumento, 1 | 2 | 3 | 4> = {
  cpf: 1,
  identidade: 1,
  'comprovante-residencia': 1,
  caf: 2,
  'comprovante-terra': 3,
  car: 4,
  'consulta-embargo': 4,
};

/**
 * pendente  → a família ainda não apresentou
 * enviado   → chegou (foto pelo WhatsApp ou entregue ao intermediário), falta conferir
 * conferido → um intermediário conferiu e está válido
 * irregular → conferido, mas com problema (vencido, CAR suspenso, embargo encontrado...)
 */
export const SITUACOES_DE_DOCUMENTO = ['pendente', 'enviado', 'conferido', 'irregular'] as const;
export type SituacaoDeDocumento = (typeof SITUACOES_DE_DOCUMENTO)[number];

export interface Documento {
  readonly tipo: TipoDeDocumento;
  readonly situacao: SituacaoDeDocumento;
  readonly observacao?: string;
  /** Referências dos arquivos que a família mandou (frente, verso...), na ordem de chegada. */
  readonly anexos?: readonly string[];
  readonly atualizadoEm: Date;
}

export function ehTipoDeDocumento(valor: string): valor is TipoDeDocumento {
  return (TIPOS_DE_DOCUMENTO as readonly string[]).includes(valor);
}

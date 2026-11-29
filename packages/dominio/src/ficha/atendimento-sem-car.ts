/**
 * Roteiro do produtor que não tem CAR (#96): onde a conversa está e o que a família relatou.
 * Tudo aqui é relato: nada foi conferido, consultado nem inscrito.
 */
export const ETAPAS_SEM_CAR = [
  'municipio',
  'imovel',
  'confirmar-imovel',
  'tem-car',
  'nunca-fez',
  'relacao',
  'documento-da-terra',
  'mapa',
  'identificacao',
  'confirmar-plano',
  'concluido',
  /** Saiu do roteiro sem plano: ver `encerramento`. */
  'encerrado',
] as const;
export type EtapaSemCar = (typeof ETAPAS_SEM_CAR)[number];

export const RELACOES_COM_A_TERRA = ['propria', 'posse', 'arrendada', 'assentamento'] as const;
export type RelacaoComATerra = (typeof RELACOES_COM_A_TERRA)[number];

export const RESPOSTAS_SOBRE_PAPEL = ['tem', 'nao-tem', 'nao-sabe'] as const;
export type RespostaSobrePapel = (typeof RESPOSTAS_SOBRE_PAPEL)[number];

export const PENDENCIAS_SEM_CAR = [
  'orientacao-especifica',
  'documento-da-terra',
  'mapa',
  'identificacao',
  'conferencia',
] as const;
export type PendenciaSemCar = (typeof PENDENCIAS_SEM_CAR)[number];

export interface AtendimentoSemCar {
  etapa: EtapaSemCar;
  iniciadoEm: Date;
  /** A família disse que não tem CAR. É relato, não resultado de consulta. */
  semCarRelatado: boolean;
  imovel?: string;
  relacao?: RelacaoComATerra;
  documentoDaTerra?: RespostaSobrePapel;
  /** O papel que a família disse ter ("declaração", por exemplo). */
  nomeDoDocumento?: string;
  mapa?: RespostaSobrePapel;
  identificacao?: RespostaSobrePapel;
  /** A família não quis informar o CPF: o roteiro segue só com orientação. */
  cpfRecusado?: boolean;
  /** Perguntado se quer pausar para tratar de outro assunto. */
  perguntouSePausa?: boolean;
  pausado?: boolean;
  encerramento?: 'cadastro-existente' | 'outra-uf';
  planoConfirmadoEm?: Date;
  /** Versão do conteúdo de orientação entregue. */
  versaoDaOrientacao?: string;
}

/** Ainda há pergunta do roteiro no ar. */
export const emAndamento = (a: AtendimentoSemCar | undefined): a is AtendimentoSemCar =>
  !!a && !a.pausado && a.etapa !== 'concluido' && a.etapa !== 'encerrado';

/** O que ainda falta, sem tratar relato como documento conferido. */
export function pendenciasSemCar(a: AtendimentoSemCar): PendenciaSemCar[] {
  const falta: Record<PendenciaSemCar, boolean> = {
    'orientacao-especifica': a.relacao === 'assentamento',
    'documento-da-terra': !!a.documentoDaTerra && a.documentoDaTerra !== 'tem',
    mapa: !!a.mapa && a.mapa !== 'tem',
    identificacao: !!a.identificacao && a.identificacao !== 'tem',
    conferencia: [a.documentoDaTerra, a.mapa, a.identificacao].includes('tem'),
  };
  return PENDENCIAS_SEM_CAR.filter((p) => falta[p]);
}

import type { Impedimento, ResumoDeImpedimentos } from '@produdoc/dominio';
import type { ImpedimentoDto, ResumoDeImpedimentosDto } from '@produdoc/contratos';

/** Domínio → contrato dos impedimentos (#76). */
export const paraImpedimento = (i: Impedimento): ImpedimentoDto => ({
  id: i.id,
  tipo: i.tipo,
  origem: i.origem,
  estado: i.estado,
  justificativa: i.justificativa ?? null,
  responsavelId: i.responsavelId,
  proximoPasso: i.proximoPasso,
  criadoPor: i.criadoPor,
  criadoEm: i.criadoEm.toISOString(),
  atualizadoEm: i.atualizadoEm.toISOString(),
  fechamento: i.fechamento ? { ...i.fechamento, em: i.fechamento.em.toISOString() } : null,
});

export const paraResumoDeImpedimentos = (r: ResumoDeImpedimentos): ResumoDeImpedimentosDto => ({
  prontidaoDocumental: r.prontidaoDocumental,
  atendimentoImpedido: r.atendimentoImpedido,
  abertos: r.abertos,
  fechados: r.fechados,
  impedimentos: r.impedimentos.map((i) => ({
    id: i.id,
    tipo: i.tipo,
    estado: i.estado,
    origem: i.origem,
    atualizadoEm: i.atualizadoEm.toISOString(),
  })),
});

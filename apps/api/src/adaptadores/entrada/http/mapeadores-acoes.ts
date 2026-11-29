import { deQuemDepende, type AcaoDeRegularizacao, type AndamentoDasAcoes } from '@produdoc/dominio';
import type { AcaoDeRegularizacaoDto, AndamentoDasAcoesDto } from '@produdoc/contratos';

/** Domínio → contrato das ações de regularização (#57). */
export const paraAcao = (a: AcaoDeRegularizacao): AcaoDeRegularizacaoDto => ({
  id: a.id,
  itemId: a.itemId,
  descricao: a.descricao,
  responsavelId: a.responsavelId,
  proximoPasso: a.proximoPasso,
  dependeDe: deQuemDepende(a),
  estado: a.estado,
  acompanharEm: a.acompanharEm ?? null,
  orgao: a.orgao ?? null,
  protocolo: a.protocolo ?? null,
  dataDoProtocolo: a.dataDoProtocolo ?? null,
  conclusao: a.conclusao ? { ...a.conclusao, em: a.conclusao.em.toISOString() } : null,
  criadaEm: a.criadaEm.toISOString(),
  atualizadaEm: a.atualizadaEm.toISOString(),
});

export const paraAndamento = (andamento: AndamentoDasAcoes): AndamentoDasAcoesDto => ({
  abertas: andamento.abertas,
  concluidas: andamento.concluidas,
  acoes: andamento.acoes.map((a) => ({
    id: a.id,
    itemId: a.itemId,
    estado: a.estado,
    dependeDe: a.dependeDe,
    acompanharEm: a.acompanharEm ?? null,
    atualizadaEm: a.atualizadaEm.toISOString(),
  })),
});

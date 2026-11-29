import type {
  ConteudoDaOrientacao,
  OrientacaoDeRegularizacao,
  VersaoDaOrientacao,
} from '@produdoc/dominio';
import type { OrientacaoDaPendencia } from '@produdoc/aplicacao';
import type {
  OrientacaoDaPendenciaDto,
  OrientacaoDeRegularizacaoDto,
  VersaoDaOrientacaoDto,
} from '@produdoc/contratos';

/** Domínio → contrato das orientações de regularização (#54). */
const conteudo = (c: ConteudoDaOrientacao): VersaoDaOrientacaoDto['conteudo'] => ({
  uf: c.uf,
  municipios: c.municipios ? [...c.municipios] : null,
  regras: c.regras.map((r) => ({ ...r }) as never),
  finalidade: c.finalidade,
  passos: [...c.passos],
  documentosNecessarios: [...c.documentosNecessarios],
  atendimento: {
    servico: c.atendimento.servico,
    canais: c.atendimento.canais.map((canal) => ({ ...canal })),
  },
  fonte: c.fonte,
});

export const paraVersao = (v: VersaoDaOrientacao): VersaoDaOrientacaoDto => ({
  versao: v.versao,
  estado: v.estado,
  conteudo: conteudo(v.conteudo),
  redigidaPor: v.redigidaPor,
  redigidaEm: v.redigidaEm.toISOString(),
  revisao: v.revisao ? { por: v.revisao.por, em: v.revisao.em.toISOString() } : null,
  retirada: v.retirada
    ? { por: v.retirada.por, em: v.retirada.em.toISOString(), motivo: v.retirada.motivo }
    : null,
});

export const paraOrientacao = (o: OrientacaoDeRegularizacao): OrientacaoDeRegularizacaoDto => ({
  id: o.id,
  requisitoId: o.requisitoId,
  criadoEm: o.criadoEm.toISOString(),
  atualizadaEm: o.atualizadaEm.toISOString(),
  versaoPublicada: o.vigente()?.versao ?? null,
  versoes: o.versoes.map(paraVersao),
});

export const paraOrientacaoDaPendencia = (r: OrientacaoDaPendencia): OrientacaoDaPendenciaDto =>
  r.tipo === 'orientacao'
    ? {
        tipo: 'orientacao',
        requisitoId: r.requisitoId!,
        orientacaoId: r.orientacaoId,
        versao: paraVersao(r.versao),
      }
    : {
        tipo: 'sem-orientacao-confiavel',
        requisitoId: r.requisitoId,
        motivo: r.motivo,
        encaminhamento: 'humano',
      };

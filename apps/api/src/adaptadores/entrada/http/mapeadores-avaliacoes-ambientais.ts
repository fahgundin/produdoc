import type {
  AvaliacaoAmbiental,
  RegistroDeVerificacaoAmbiental,
  ResumoDaAvaliacaoAmbiental,
} from '@produdoc/dominio';
import type {
  AvaliacaoAmbientalDto,
  RegistroDeVerificacaoAmbientalDto,
  ResumoDasAvaliacoesAmbientaisDto,
} from '@produdoc/contratos';

/** Domínio → contrato das avaliações ambientais (#85). */
const paraRegistro = (r: RegistroDeVerificacaoAmbiental): RegistroDeVerificacaoAmbientalDto => ({
  versao: r.versao,
  escopo: r.escopo,
  descricaoDoEscopo: r.descricaoDoEscopo ?? null,
  origem: r.origem,
  fonte: { ...r.fonte },
  consultadoEm: r.consultadoEm.toISOString(),
  alcance: r.alcance,
  resultado: r.resultado,
  motivo: r.motivo ?? null,
  limitacao: r.limitacao ?? null,
  evidencias: r.evidencias.map((e) => ({ ...e })),
  acaoId: r.acaoId ?? null,
  proximaProvidencia: r.proximaProvidencia ?? null,
  registradoPor: r.registradoPor,
  registradoEm: r.registradoEm.toISOString(),
});

export const paraAvaliacaoAmbiental = (a: AvaliacaoAmbiental): AvaliacaoAmbientalDto => ({
  id: a.id,
  imovel: { descricao: a.imovel.descricao, identificador: a.imovel.identificador ?? null },
  registros: a.registros.map(paraRegistro),
  criadoPor: a.criadoPor,
  criadoEm: a.criadoEm.toISOString(),
  atualizadoEm: a.atualizadoEm.toISOString(),
});

export const paraResumoDasAvaliacoesAmbientais = (
  resumos: readonly ResumoDaAvaliacaoAmbiental[],
): ResumoDasAvaliacoesAmbientaisDto => ({
  avaliacoes: resumos.map((a) => ({
    id: a.id,
    imovel: { descricao: a.imovel.descricao, identificador: a.imovel.identificador ?? null },
    atualizadoEm: a.atualizadoEm.toISOString(),
    verificacoes: a.verificacoes.map((v) => ({
      escopo: v.escopo,
      descricaoDoEscopo: v.descricaoDoEscopo ?? null,
      versoes: v.versoes,
      atual: {
        versao: v.atual.versao,
        resultado: v.atual.resultado,
        origem: v.atual.origem,
        fonte: { ...v.atual.fonte },
        consultadoEm: v.atual.consultadoEm.toISOString(),
        alcance: v.atual.alcance,
        motivo: v.atual.motivo ?? null,
        limitacao: v.atual.limitacao ?? null,
        proximaProvidencia: v.atual.proximaProvidencia ?? null,
        acaoId: v.atual.acaoId ?? null,
        evidencias: v.atual.evidencias,
      },
      precisaNovaVerificacao: v.precisaNovaVerificacao,
      ultimaConclusiva: v.ultimaConclusiva
        ? { ...v.ultimaConclusiva, consultadoEm: v.ultimaConclusiva.consultadoEm.toISOString() }
        : null,
    })),
  })),
});

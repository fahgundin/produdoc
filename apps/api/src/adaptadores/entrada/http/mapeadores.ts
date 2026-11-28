import type { Documento, FichaFamilia } from '@produdoc/dominio';
import { CAMADA_DO_DOCUMENTO } from '@produdoc/dominio';
import type { DocumentoDto, FichaDetalheDto, FichaResumoDto } from '@produdoc/contratos';

/** Domínio → contrato. Único lugar onde a forma pública é montada. CPF nunca sai sem máscara. */
const documento = (d: Documento): DocumentoDto => ({
  tipo: d.tipo,
  camada: CAMADA_DO_DOCUMENTO[d.tipo],
  situacao: d.situacao,
  ...(d.observacao ? { observacao: d.observacao } : {}),
  atualizadoEm: d.atualizadoEm.toISOString(),
});

export const paraResumo = (f: FichaFamilia): FichaResumoDto => {
  const passo = f.proximoPasso();
  return {
    id: f.id,
    nomeResponsavel: f.nomeResponsavel,
    municipio: f.municipio,
    uf: f.uf,
    origem: f.origem,
    progresso: f.progresso(),
    proximoPasso: passo ? documento(passo) : null,
    atualizadaEm: f.atualizadaEm.toISOString(),
  };
};

export const paraDetalhe = (f: FichaFamilia): FichaDetalheDto => ({
  ...paraResumo(f),
  telefone: f.telefone.valor,
  cpfMascarado: f.cpf?.mascarado() ?? null,
  documentos: f.documentos.map(documento),
  criadaEm: f.criadaEm.toISOString(),
});

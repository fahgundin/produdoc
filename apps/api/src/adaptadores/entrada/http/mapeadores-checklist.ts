import type {
  EventoDoChecklist,
  ItemDoChecklist,
  LeituraDoChecklist,
  ModeloDeChecklist,
  Requisito,
} from '@produdoc/dominio';
import type {
  ChecklistDaFichaDto,
  EventoDoChecklistDto,
  ItemDoChecklistDto,
  ModeloDeChecklistDto,
  RequisitoDto,
} from '@produdoc/contratos';

/** Domínio → contrato do catálogo e do checklist da ficha. */
export const paraItem = (i: ItemDoChecklist): ItemDoChecklistDto => ({
  id: i.id,
  requisitoId: i.requisitoId ?? null,
  origem: i.origem,
  nome: i.nome,
  nomeSimples: i.nomeSimples,
  descricao: i.descricao,
  camada: i.camada,
  orgaoEmissor: i.orgaoEmissor ?? null,
  linkDeReferencia: i.linkDeReferencia ?? null,
  validadeEmDias: i.validadeEmDias ?? null,
  situacao: i.situacao,
  ...(i.observacao ? { observacao: i.observacao } : {}),
  atualizadoEm: i.atualizadoEm.toISOString(),
  dispensa: i.dispensa
    ? { motivo: i.dispensa.motivo, por: i.dispensa.por, em: i.dispensa.em.toISOString() }
    : null,
});

const evento = (e: EventoDoChecklist): EventoDoChecklistDto => ({
  ...e,
  em: e.em.toISOString(),
});

const paraProntidao = (c: LeituraDoChecklist) => {
  const { camadas, ...totais } = c.prontidao();
  return { ...totais, camadas: camadas.map((camada) => ({ ...camada })) };
};

export const paraChecklist = (c: LeituraDoChecklist): ChecklistDaFichaDto => ({
  modeloId: c.modeloId ?? null,
  itens: c.itens.map(paraItem),
  historico: c.historico.map(evento),
  prontidao: paraProntidao(c),
});

export const paraRequisito = (r: Requisito): RequisitoDto => {
  const d = r.dados;
  return {
    id: r.id,
    nome: d.nome,
    nomeSimples: d.nomeSimples,
    descricao: d.descricao,
    camada: d.camada,
    orgaoEmissor: d.orgaoEmissor ?? null,
    linkDeReferencia: d.linkDeReferencia,
    validadeEmDias: d.validadeEmDias ?? null,
    regras: d.regras.map((regra) => ({
      ...(regra.tiposDePosse ? { tiposDePosse: [...regra.tiposDePosse] } : {}),
      ...(regra.atividades ? { atividades: [...regra.atividades] } : {}),
      ...(regra.ufs ? { ufs: [...regra.ufs] } : {}),
      ...(regra.municipios ? { municipios: [...regra.municipios] } : {}),
      ...(regra.areaMinimaHectares !== undefined
        ? { areaMinimaHectares: regra.areaMinimaHectares }
        : {}),
      ...(regra.areaMaximaHectares !== undefined
        ? { areaMaximaHectares: regra.areaMaximaHectares }
        : {}),
      ...(regra.linhasDeCredito ? { linhasDeCredito: [...regra.linhasDeCredito] } : {}),
    })),
    situacao: r.situacao,
    criadoEm: r.criadoEm.toISOString(),
    revisadoEm: r.revisadoEm.toISOString(),
    revisadoPor: r.revisadoPor,
  };
};

export const paraModelo = (m: ModeloDeChecklist): ModeloDeChecklistDto => ({
  id: m.id,
  nome: m.dados.nome,
  descricao: m.dados.descricao,
  uf: m.dados.uf,
  linhaDeCredito: m.dados.linhaDeCredito ?? null,
  requisitoIds: [...m.dados.requisitoIds],
  situacao: m.situacao,
  criadoEm: m.criadoEm.toISOString(),
  revisadoEm: m.revisadoEm.toISOString(),
  revisadoPor: m.revisadoPor,
});

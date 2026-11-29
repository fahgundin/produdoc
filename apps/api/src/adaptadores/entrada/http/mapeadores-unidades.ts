import type { IndicacaoDaPendencia, ResultadoDaBuscaExterna } from '@produdoc/aplicacao';
import type { UnidadeDeAtendimento } from '@produdoc/dominio';
import type {
  IndicacaoDeUnidadesDto,
  ResultadoDaBuscaExternaDto,
  UnidadeDeAtendimentoDto,
} from '@produdoc/contratos';

/** Domínio → contrato das unidades de atendimento (#55). */
export const paraUnidade = (u: UnidadeDeAtendimento): UnidadeDeAtendimentoDto => {
  const f = u.foto();
  return {
    id: f.id,
    situacao: f.situacao,
    nome: f.nome,
    instituicao: f.instituicao,
    servicos: f.servicos.map((s) => ({ ...s })),
    municipiosAtendidos: [...f.municipiosAtendidos],
    endereco: { ...f.endereco },
    contatos: f.contatos.map((c) => ({ ...c })),
    atendimentoRemoto: f.atendimentoRemoto,
    agendamento: f.agendamento ?? null,
    coordenadas: f.coordenadas ? { ...f.coordenadas } : null,
    fonte: f.fonte,
    origem:
      f.origem.tipo === 'cadastro'
        ? { tipo: 'cadastro', por: f.origem.por }
        : {
            tipo: 'busca-externa',
            provedor: f.origem.provedor,
            consultadaEm: f.origem.consultadaEm.toISOString(),
          },
    verificacao: f.verificacao
      ? { por: f.verificacao.por, em: f.verificacao.em.toISOString() }
      : null,
    retirada: f.retirada
      ? { por: f.retirada.por, em: f.retirada.em.toISOString(), motivo: f.retirada.motivo }
      : null,
    criadaEm: f.criadaEm.toISOString(),
    atualizadaEm: f.atualizadaEm.toISOString(),
  };
};

export const paraResultadoDaBusca = (r: ResultadoDaBuscaExterna): ResultadoDaBuscaExternaDto =>
  r.tipo === 'concluida'
    ? {
        tipo: 'concluida',
        provedor: r.provedor,
        consultadaEm: r.consultadaEm.toISOString(),
        novas: r.novas.map(paraUnidade),
        repetidas: r.repetidas,
        invalidas: r.invalidas,
      }
    : r;

export const paraIndicacao = (r: IndicacaoDaPendencia): IndicacaoDeUnidadesDto => {
  switch (r.tipo) {
    case 'municipio-necessario':
      return { tipo: r.tipo, requisitoId: r.requisitoId, motivo: r.motivo };
    case 'sem-unidade':
      return { tipo: r.tipo, requisitoId: r.requisitoId, encaminhamento: 'humano' };
    case 'unidades':
      return {
        tipo: 'unidades',
        requisitoId: r.requisitoId!,
        municipio: r.municipio,
        haOpcaoLocal: r.haOpcaoLocal,
        proximidade: r.proximidade,
        referencia: r.referencia ? { ...r.referencia } : null,
        opcoes: r.opcoes.map((o) => {
          const f = o.unidade.foto();
          return {
            unidadeId: f.id,
            nome: f.nome,
            instituicao: f.instituicao,
            servico: o.servico.descricao,
            endereco: { ...f.endereco },
            contatos: f.contatos.map((c) => ({ ...c })),
            atendimentoRemoto: f.atendimentoRemoto,
            agendamento: f.agendamento ?? null,
            fonte: f.fonte,
            // Só unidade publicada é indicada, e toda publicada tem verificação.
            verificadaEm: (f.verificacao?.em ?? f.atualizadaEm).toISOString(),
            atendeOMunicipio: o.atendeOMunicipio,
            distancia: o.distancia ? { ...o.distancia } : null,
          };
        }),
      };
  }
};

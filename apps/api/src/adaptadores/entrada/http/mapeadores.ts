import type {
  CampoCadastral,
  DadosCadastrais,
  EventoDaFicha,
  FichaFamilia,
  MembroDaFamilia,
  NomeDoCampo,
  RelatorioDeValidacao,
  ValoresCadastrais,
} from '@produdoc/dominio';
import { NOMES_DOS_CAMPOS, pendenciasSemCar } from '@produdoc/dominio';
import type { Lead } from '@produdoc/aplicacao';
import type {
  DadosCadastraisDto,
  EventoDaFichaDto,
  FichaDetalheDto,
  FichaResumoDto,
  LeadDto,
  MembroDto,
  RelatorioDeValidacaoDto,
} from '@produdoc/contratos';
import { paraAcao } from './mapeadores-acoes';
import { paraChecklist, paraItem } from './mapeadores-checklist';
import { paraImpedimento, paraResumoDeImpedimentos } from './mapeadores-impedimentos';

/** Domínio → contrato. Único lugar onde a forma pública é montada. CPF nunca sai sem máscara. */

const membro = ({ cpf, ...resto }: MembroDaFamilia): MembroDto => ({
  ...resto,
  cpfMascarado: cpf?.mascarado() ?? null,
});

/** Converte o valor de um campo; membros perdem o CPF aberto. */
const valor = <C extends NomeDoCampo>(nome: C, v: ValoresCadastrais[C]) =>
  nome === 'membros' ? (v as MembroDaFamilia[]).map(membro) : v;

const data = (d: Date | undefined) => (d ? { confirmadoEm: d.toISOString() } : {});

const campo = <C extends NomeDoCampo>(
  nome: C,
  c: CampoCadastral<ValoresCadastrais[C]>,
  consentiu: boolean,
) => ({
  valor: valor(nome, c.valor),
  origem: c.origem,
  confirmacao: c.confirmacao,
  registradoEm: c.registradoEm.toISOString(),
  ...data(c.confirmadoEm),
  precisaRevisao: c.precisaRevisao === true,
  ...(c.perguntarNovamente ? { perguntarNovamente: true } : {}),
  ...(consentiu && c.confirmacao === 'rascunho' && c.evidenciaDeAudio
    ? {
        evidenciaDeAudio: {
          transcricao: c.evidenciaDeAudio.transcricao,
          audioDisponivel: Boolean(c.evidenciaDeAudio.referencia),
        },
      }
    : {}),
  historico: c.historico.map((h) => ({
    valor: valor(nome, h.valor),
    origem: h.origem,
    confirmacao: h.confirmacao,
    registradoEm: h.registradoEm.toISOString(),
    ...data(h.confirmadoEm),
    precisaRevisao: h.precisaRevisao === true,
    substituidoEm: h.substituidoEm.toISOString(),
  })),
});

export const paraDadosCadastrais = (
  dados: DadosCadastrais,
  consentiu = false,
): DadosCadastraisDto =>
  Object.fromEntries(
    NOMES_DOS_CAMPOS.flatMap((nome) => {
      const c = dados.campo(nome);
      return c ? [[nome, campo(nome, c, consentiu)]] : [];
    }),
  ) as DadosCadastraisDto;

const evento = (e: EventoDaFicha): EventoDaFichaDto => ({ ...e, em: e.em.toISOString() });

const relatorio = (r: RelatorioDeValidacao): RelatorioDeValidacaoDto => ({
  geradoEm: r.geradoEm.toISOString(),
  indicador: r.indicador,
  validador: r.validador,
  itens: r.itens.map((i) => ({ ...i })),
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
    proximoPasso: passo ? paraItem(passo) : null,
    etapa: f.etapa,
    aguardandoResposta: f.aguardandoResposta,
    possivelLead: f.possivelLead,
    interpretandoHistoria: f.interpretandoHistoria,
    instituicaoId: f.instituicaoId ?? null,
    intermediarioId: f.intermediarioId ?? null,
    indicadorDeValidacao: f.validacao?.indicador ?? null,
    atualizadaEm: f.atualizadaEm.toISOString(),
  };
};

export const paraDetalhe = (f: FichaFamilia): FichaDetalheDto => ({
  ...paraResumo(f),
  telefone: f.telefone.valor,
  cpfMascarado: f.cpf?.mascarado() ?? null,
  checklist: paraChecklist(f.checklist),
  acoes: f.acoes.map(paraAcao),
  impedimentos: f.impedimentos.map(paraImpedimento),
  resumoDeImpedimentos: paraResumoDeImpedimentos(f.resumoDeImpedimentos()),
  dadosCadastrais: paraDadosCadastrais(f.dados, f.consentiu),
  camposSemResposta: f.camposSemResposta,
  eventos: f.eventos.map(evento),
  botPausadoAte: f.fimDaPausaDoBot?.toISOString() ?? null,
  validacao: f.validacao ? relatorio(f.validacao) : null,
  atendimentoSemCar: paraAtendimentoSemCar(f),
  criadaEm: f.criadaEm.toISOString(),
});

function paraAtendimentoSemCar(f: FichaFamilia): FichaDetalheDto['atendimentoSemCar'] {
  const a = f.atendimentoSemCar;
  if (!a) return null;
  const { iniciadoEm, planoConfirmadoEm, ...resto } = a;
  // Controle interno da conversa, fora do contrato.
  delete resto.perguntouSePausa;
  return {
    ...resto,
    iniciadoEm: iniciadoEm.toISOString(),
    ...(planoConfirmadoEm ? { planoConfirmadoEm: planoConfirmadoEm.toISOString() } : {}),
    pendencias: pendenciasSemCar(a),
  };
}

/** Resumo do lead: leva só os nomes do que foi coletado, nunca valores nem texto do validador. */
export const paraLead = ({ ficha: f, leadDesde, semResponsavelAlemDoPrazo }: Lead): LeadDto => {
  const documentos = f.checklist.ativos;
  return {
    id: f.id,
    nomeResponsavel: f.nomeResponsavel,
    municipio: f.municipio,
    uf: f.uf,
    primeiroContatoEm: f.criadaEm.toISOString(),
    leadDesde: leadDesde.toISOString(),
    instituicaoId: f.instituicaoId ?? null,
    intermediarioId: f.intermediarioId ?? null,
    coletado: {
      cpfInformado: Boolean(f.cpf),
      campos: NOMES_DOS_CAMPOS.filter((nome) => f.dados.campo(nome)),
      documentosRecebidos: documentos.filter(
        (d) => d.situacao === 'enviado' || d.situacao === 'conferido',
      ).length,
      documentosExigidos: documentos.length,
    },
    indicadorDeValidacao: f.validacao?.indicador ?? null,
    pontosDeAtencao: (f.validacao?.itens ?? [])
      .filter((i) => i.situacao !== 'ok')
      .map(({ assunto, situacao }) => ({ assunto, situacao })),
    semResponsavelAlemDoPrazo,
  };
};

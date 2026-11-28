import type {
  CampoCadastral,
  DadosCadastrais,
  Documento,
  EventoDaFicha,
  FichaFamilia,
  MembroDaFamilia,
  NomeDoCampo,
  RelatorioDeValidacao,
  ValoresCadastrais,
} from '@produdoc/dominio';
import { CAMADA_DO_DOCUMENTO, NOMES_DOS_CAMPOS } from '@produdoc/dominio';
import type {
  DadosCadastraisDto,
  DocumentoDto,
  EventoDaFichaDto,
  FichaDetalheDto,
  FichaResumoDto,
  MembroDto,
  RelatorioDeValidacaoDto,
} from '@produdoc/contratos';

/** Domínio → contrato. Único lugar onde a forma pública é montada. CPF nunca sai sem máscara. */
const documento = (d: Documento): DocumentoDto => ({
  tipo: d.tipo,
  camada: CAMADA_DO_DOCUMENTO[d.tipo],
  situacao: d.situacao,
  ...(d.observacao ? { observacao: d.observacao } : {}),
  atualizadoEm: d.atualizadoEm.toISOString(),
});

const membro = ({ cpf, ...resto }: MembroDaFamilia): MembroDto => ({
  ...resto,
  cpfMascarado: cpf?.mascarado() ?? null,
});

/** Converte o valor de um campo; membros perdem o CPF aberto. */
const valor = <C extends NomeDoCampo>(nome: C, v: ValoresCadastrais[C]) =>
  nome === 'membros' ? (v as MembroDaFamilia[]).map(membro) : v;

const data = (d: Date | undefined) => (d ? { confirmadoEm: d.toISOString() } : {});

const campo = <C extends NomeDoCampo>(nome: C, c: CampoCadastral<ValoresCadastrais[C]>) => ({
  valor: valor(nome, c.valor),
  origem: c.origem,
  confirmacao: c.confirmacao,
  registradoEm: c.registradoEm.toISOString(),
  ...data(c.confirmadoEm),
  precisaRevisao: c.precisaRevisao === true,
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

export const paraDadosCadastrais = (dados: DadosCadastrais): DadosCadastraisDto =>
  Object.fromEntries(
    NOMES_DOS_CAMPOS.flatMap((nome) => {
      const c = dados.campo(nome);
      return c ? [[nome, campo(nome, c)]] : [];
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
    proximoPasso: passo ? documento(passo) : null,
    etapa: f.etapa,
    aguardandoResposta: f.aguardandoResposta,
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
  documentos: f.documentos.map(documento),
  dadosCadastrais: paraDadosCadastrais(f.dados),
  eventos: f.eventos.map(evento),
  validacao: f.validacao ? relatorio(f.validacao) : null,
  criadaEm: f.criadaEm.toISOString(),
});

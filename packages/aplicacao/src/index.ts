export { ErroDeAplicacao, type CodigoDeErroDeAplicacao } from './erros';
export { AcessoAFichas, podeVerFicha, type Ator } from './acesso';
export type {
  RepositorioDeUsuarios,
  CifradorDeSenha,
  Sessoes,
  TrilhaDeAuditoria,
  RegistroDeAcesso,
  AcaoAuditada,
} from './portas/acesso';
export { Entrar, IdentificarSessao } from './casos-de-uso/sessao';
export { ListarAcessosDaFicha } from './casos-de-uso/acessos-da-ficha';
export type { RepositorioDeFichas, FiltroDeFichas } from './portas/repositorio-de-fichas';
export type {
  RepositorioDeRequisitos,
  FiltroDeRequisitos,
  FiltroDeModelos,
  FiltroDeOrientacoes,
} from './portas/repositorio-de-requisitos';
export { MontadorDeChecklist } from './montador-de-checklist';
export { CarregarCatalogoInicial } from './casos-de-uso/carregar-catalogo-inicial';
export {
  CadastrarRequisito,
  RevisarRequisito,
  AlterarSituacaoDoRequisito,
  ListarRequisitos,
  ConsultarRequisito,
  CadastrarModelo,
  RevisarModelo,
  AlterarSituacaoDoModelo,
  ListarModelos,
  ConsultarModelo,
  type EntradaCadastrarRequisito,
  type EntradaRevisarRequisito,
  type EntradaAlterarSituacao,
  type EntradaCadastrarModelo,
  type EntradaRevisarModelo,
} from './casos-de-uso/catalogo';
export {
  CriarOrientacao,
  RedigirOrientacao,
  PublicarOrientacao,
  RetirarOrientacao,
  ListarOrientacoes,
  ConsultarOrientacao,
  ConsultarVersaoDaOrientacao,
  OrientadorDePendencias,
  OrientarPendenciaDaFicha,
  type EntradaCriarOrientacao,
  type EntradaRedigirOrientacao,
  type EntradaPublicarOrientacao,
  type EntradaRetirarOrientacao,
  type EntradaOrientarPendencia,
  type OrientacaoDaPendencia,
} from './casos-de-uso/orientacoes';
export type { RepositorioDeUnidades, FiltroDeUnidades } from './portas/repositorio-de-unidades';
export {
  SEM_REFERENCIA_DE_MUNICIPIOS,
  type ReferenciaDeMunicipios,
} from './portas/referencia-de-municipios';
export {
  SEM_BUSCA_DE_UNIDADES,
  type BuscaDeUnidades,
  type PedidoDeBuscaDeUnidades,
  type UnidadeEncontrada,
} from './portas/busca-de-unidades';
export {
  CadastrarUnidade,
  AtualizarUnidade,
  PublicarUnidade,
  RetirarUnidade,
  ListarUnidades,
  ConsultarUnidade,
  BuscarUnidadesExternas,
  IndicadorDeUnidades,
  IndicarUnidadesParaPendencia,
  type EntradaCadastrarUnidade,
  type EntradaAtualizarUnidade,
  type EntradaRetirarUnidade,
  type EntradaBuscarUnidadesExternas,
  type EntradaIndicarUnidades,
  type ResultadoDaBuscaExterna,
  type IndicacaoDaPendencia,
} from './casos-de-uso/unidades-de-atendimento';
export {
  MontarChecklistDaFicha,
  AcrescentarItemAoChecklist,
  DispensarItemDoChecklist,
  ReativarItemDoChecklist,
  AlterarItemDoChecklist,
  type EntradaMontarChecklist,
  type EntradaAcrescentarItem,
  type EntradaDispensarItem,
  type EntradaItemDoChecklist,
  type EntradaAlterarItem,
} from './casos-de-uso/checklist-da-ficha';
export type { Mensageiro } from './portas/mensageiro';
export type { Transcritor, Transcricao } from './portas/transcritor';
export {
  INTENCOES,
  SEM_CLASSIFICADOR,
  type ClassificadorDeIntencao,
  type Intencao,
} from './portas/classificador-de-intencao';
export {
  SEM_DOWNLOAD,
  TAMANHO_MAXIMO_DO_ARQUIVO,
  type ArmazemDeMidia,
  type ArquivoRecebido,
} from './portas/armazem-de-midia';
export { SEM_LEITOR, type LeitorDeDocumento } from './portas/leitor-de-documento';
export type { DescarteDeAudio } from './portas/descarte-de-audio';
export type {
  RegistroDeTranscricoes,
  TranscricaoRegistrada,
} from './portas/registro-de-transcricoes';
export type {
  ConsultaDeEmbargos,
  ConsentimentoDeConsulta,
  PoliticaDeChecagemDeEmbargo,
  ResultadoDaConsultaDeEmbargos,
  TermoDeEmbargo,
} from './portas/consulta-de-embargos';
export {
  ChecarEmbargoDaFicha,
  type EntradaChecarEmbargo,
  type ResultadoDaChecagemDeEmbargo,
} from './casos-de-uso/checar-embargo';
export type {
  ExtratorDeDados,
  ResultadoDaExtracao,
  PoliticaDeExtracaoExterna,
  SugestaoDeCampo,
} from './portas/extrator-de-dados';
export {
  RegistrarRelatoDoAgricultor,
  LIMIAR_DE_CONFIANCA,
  type EntradaRegistrarRelato,
  type ResultadoDoRelato,
} from './casos-de-uso/registrar-relato-do-agricultor';
export type {
  ValidadorDeCadastro,
  PoliticaDeProvedorDeValidacao,
  EntradaDoValidador,
  ResultadoDoValidador,
  CamposParaValidar,
} from './portas/validador-de-cadastro';
export {
  ValidarCadastro,
  entradaDoValidador,
  itensValidosDoAgente,
  type ResultadoDaValidacao,
} from './casos-de-uso/validar-cadastro';
export type { Relogio } from './portas/relogio';
export type { GeradorDeId } from './portas/gerador-de-id';
export { CriarFicha, type EntradaCriarFicha } from './casos-de-uso/criar-ficha';
export { ConsultarFicha, ListarFichas, type FiltroDaFila } from './casos-de-uso/consultar-fichas';
export {
  AtualizarDocumento,
  type EntradaAtualizarDocumento,
  type ResultadoAtualizarDocumento,
} from './casos-de-uso/atualizar-documento';
export {
  ResponderAoAgricultor,
  type EntradaResponderAoAgricultor,
} from './casos-de-uso/responder-ao-agricultor';
export {
  AtenderMensagemWhatsApp,
  type MensagemRecebida,
  type ResultadoDoAtendimento,
} from './casos-de-uso/atender-mensagem-whatsapp';
export { textoDoProximoPasso, DIAS_DE_RETENCAO_DO_AUDIO } from './casos-de-uso/textos';
export { DevolverAoBot } from './casos-de-uso/devolver-ao-bot';
export { ApagarRelatosRetidosVencidos } from './casos-de-uso/apagar-relatos-retidos';
export {
  RegistrarDadoCadastral,
  ConfirmarDadoCadastral,
  type EntradaRegistrarDado,
  type EntradaConfirmarDado,
} from './casos-de-uso/dados-cadastrais';
export {
  MudarEtapa,
  AtribuirFicha,
  type EntradaMudarEtapa,
  type EntradaAtribuirFicha,
} from './casos-de-uso/acompanhamento';
export {
  CriarAcaoDeRegularizacao,
  AlterarAcaoDeRegularizacao,
  MudarEstadoDaAcao,
  ConsultarAndamentoDasAcoes,
  type EntradaCriarAcao,
  type EntradaAlterarAcao,
  type EntradaMudarEstadoDaAcao,
} from './casos-de-uso/acoes-de-regularizacao';
export {
  RegistrarImpedimento,
  AlterarImpedimento,
  MudarEstadoDoImpedimento,
  ConsultarResumoDeImpedimentos,
  type EntradaRegistrarImpedimento,
  type EntradaAlterarImpedimento,
  type EntradaMudarEstadoDoImpedimento,
} from './casos-de-uso/impedimentos';
export {
  RegistrarAvaliacaoAmbiental,
  RegistrarVerificacaoAmbiental,
  ListarAvaliacoesAmbientais,
  ConsultarResumoDasAvaliacoesAmbientais,
  type EntradaRegistrarAvaliacaoAmbiental,
  type EntradaRegistrarVerificacaoAmbiental,
} from './casos-de-uso/avaliacoes-ambientais';
export { EnviarBoasVindas, type EntradaEnviarBoasVindas } from './casos-de-uso/enviar-boas-vindas';
export {
  ListarLeads,
  AssumirLead,
  AtribuirLead,
  DescartarLead,
  ListarColegas,
  type Lead,
  type CaixaDeLeads,
} from './casos-de-uso/leads';
export { EnviarRespostas, type ResultadoDoEnvio } from './casos-de-uso/enviar-respostas';
export { FilaPorChave } from './fila-por-chave';
export { ProcessarEntrada, type ResultadoDaEntrada } from './casos-de-uso/processar-entrada';
export {
  POLITICA_PADRAO_DE_TENTATIVAS,
  proximaTentativa,
  type PoliticaDeTentativas,
} from './politica-de-tentativas';
export type { CaixaDeEntrada, EntradaDaCaixa, EstadoDaEntrada } from './portas/caixa-de-entrada';
export type {
  CaixaDeSaida,
  EstadoDaResposta,
  NovaResposta,
  RespostaDaCaixa,
} from './portas/caixa-de-saida';

export { RevisarDadoCadastral } from './casos-de-uso/revisar-dado-cadastral';
export type { LeituraDeAudio } from './portas/leitura-de-audio';
export { ExportarFicha } from './casos-de-uso/exportar-ficha';
export {
  FORMATOS_DE_EXPORTACAO,
  type FormatoDeExportacao,
  type GeradorDeExportacao,
} from './portas/gerador-de-exportacao';

export { PreverAplicabilidade } from './casos-de-uso/prever-aplicabilidade';

export type { RepositorioDeInstituicoes } from './portas/repositorio-de-instituicoes';
export { SEM_LOCALIZADOR, type LocalizadorDeMunicipio } from './portas/localizador-de-municipio';
export { RotearLead, type ResultadoDoRoteamento } from './casos-de-uso/rotear-lead';
export {
  CadastrarInstituicao,
  ConsultarMinhaInstituicao,
  ListarInstituicoes,
  ReencaminharLead,
  mensagemDeConvite,
  type EntradaReencaminharLead,
  type ResultadoDoReencaminhamento,
} from './casos-de-uso/instituicoes';

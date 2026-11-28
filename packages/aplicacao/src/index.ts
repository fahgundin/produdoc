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
export type { Mensageiro } from './portas/mensageiro';
export type { Transcritor, Transcricao } from './portas/transcritor';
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
export { ConsultarFicha, ListarFichas } from './casos-de-uso/consultar-fichas';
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
export { textoDoProximoPasso, NOME_SIMPLES } from './casos-de-uso/textos';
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
export { EnviarBoasVindas, type EntradaEnviarBoasVindas } from './casos-de-uso/enviar-boas-vindas';
export { EnviarRespostas, type ResultadoDoEnvio } from './casos-de-uso/enviar-respostas';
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

export { ErroDeAplicacao } from './erros';
export type { RepositorioDeFichas, FiltroDeFichas } from './portas/repositorio-de-fichas';
export type { Mensageiro } from './portas/mensageiro';
export type { Transcritor } from './portas/transcritor';
export type { Relogio } from './portas/relogio';
export type { GeradorDeId } from './portas/gerador-de-id';
export { CriarFicha, type EntradaCriarFicha } from './casos-de-uso/criar-ficha';
export { ConsultarFicha, ListarFichas } from './casos-de-uso/consultar-fichas';
export {
  AtualizarDocumento,
  type EntradaAtualizarDocumento,
} from './casos-de-uso/atualizar-documento';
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

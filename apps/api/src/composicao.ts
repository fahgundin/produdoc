import { randomBytes } from 'node:crypto';
import {
  AcessoAFichas,
  AtenderMensagemWhatsApp,
  AtribuirFicha,
  AtualizarDocumento,
  ConfirmarDadoCadastral,
  ConsultarFicha,
  CriarFicha,
  Entrar,
  IdentificarSessao,
  ListarAcessosDaFicha,
  ListarFichas,
  MudarEtapa,
  RegistrarDadoCadastral,
  type CifradorDeSenha,
  type GeradorDeId,
  type Mensageiro,
  type Relogio,
  type RepositorioDeFichas,
  type RepositorioDeUsuarios,
  type Sessoes,
  type Transcritor,
  type TrilhaDeAuditoria,
} from '@produdoc/aplicacao';
import Fastify from 'fastify';
import { rotasDeFichas } from './adaptadores/entrada/http/rotas-fichas';
import { rotasDoWhatsApp } from './adaptadores/entrada/http/rotas-whatsapp';
import { exigirSessao, rotasDeSessao } from './adaptadores/entrada/http/sessao';
import { tratarErro } from './adaptadores/entrada/http/tratador-de-erros';
import { CifradorScrypt } from './adaptadores/saida/cifrador-scrypt';
import {
  GeradorDeUuid,
  RelogioDoSistema,
  RepositorioDeFichasEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from './adaptadores/saida/infra';
import { MensageiroConsole } from './adaptadores/saida/mensageiro-console';
import { SessoesAssinadas } from './adaptadores/saida/sessoes-assinadas';
import { TranscritorIndisponivel } from './adaptadores/saida/transcritor-indisponivel';

export interface Dependencias {
  repositorio: RepositorioDeFichas;
  usuarios: RepositorioDeUsuarios;
  trilha: TrilhaDeAuditoria;
  cifrador: CifradorDeSenha;
  sessoes: Sessoes;
  mensageiro: Mensageiro;
  transcritor: Transcritor;
  relogio: Relogio;
  ids: GeradorDeId;
  tokenDeVerificacaoWhatsApp: string;
  log: boolean;
}

/** Sem SESSAO_SEGREDO (dev), gera um segredo por execução: as sessões caem ao reiniciar. */
const segredoDaSessao = () => process.env.SESSAO_SEGREDO ?? randomBytes(48).toString('base64url');

/**
 * Raiz de composição: ÚNICO lugar que conhece adaptadores concretos.
 * Testes passam dublês por aqui; produção usa os padrões.
 */
export function montarApp(sobrescritas: Partial<Dependencias> = {}) {
  const relogio = sobrescritas.relogio ?? new RelogioDoSistema();
  const d: Dependencias = {
    repositorio: new RepositorioDeFichasEmMemoria(),
    usuarios: new RepositorioDeUsuariosEmMemoria(),
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    cifrador: new CifradorScrypt(),
    sessoes: new SessoesAssinadas(segredoDaSessao(), relogio),
    mensageiro: new MensageiroConsole(),
    transcritor: new TranscritorIndisponivel(),
    relogio,
    ids: new GeradorDeUuid(),
    tokenDeVerificacaoWhatsApp: process.env.WHATSAPP_VERIFY_TOKEN ?? 'dev',
    log: true,
    ...sobrescritas,
  };
  const acesso = new AcessoAFichas(d.repositorio, d.trilha, d.relogio);

  const app = Fastify({ logger: d.log });
  app.setErrorHandler(tratarErro);
  app.get('/saude', async () => ({ ok: true }));

  // Públicas: login e webhook do WhatsApp (este terá assinatura da Meta na #8).
  rotasDeSessao(app, { entrar: new Entrar(d.usuarios, d.cifrador, d.sessoes) });
  rotasDoWhatsApp(app, {
    atender: new AtenderMensagemWhatsApp(
      d.repositorio,
      d.mensageiro,
      d.transcritor,
      d.ids,
      d.relogio,
    ),
    tokenDeVerificacao: d.tokenDeVerificacaoWhatsApp,
  });

  // Painel: tudo exige sessão.
  void app.register(async (painel) => {
    exigirSessao(painel, new IdentificarSessao(d.usuarios, d.sessoes));
    rotasDeFichas(painel, {
      criarFicha: new CriarFicha(d.repositorio, d.ids, d.relogio),
      consultarFicha: new ConsultarFicha(acesso),
      listarFichas: new ListarFichas(d.repositorio),
      atualizarDocumento: new AtualizarDocumento(acesso, d.mensageiro, d.relogio),
      registrarDado: new RegistrarDadoCadastral(acesso, d.relogio),
      confirmarDado: new ConfirmarDadoCadastral(acesso, d.relogio),
      mudarEtapa: new MudarEtapa(acesso, d.relogio),
      atribuirFicha: new AtribuirFicha(acesso, d.usuarios, d.relogio),
      listarAcessos: new ListarAcessosDaFicha(acesso, d.trilha),
    });
  });

  return { app, dependencias: d };
}

import {
  AtenderMensagemWhatsApp,
  AtribuirFicha,
  AtualizarDocumento,
  ConfirmarDadoCadastral,
  ConsultarFicha,
  CriarFicha,
  ListarFichas,
  MudarEtapa,
  RegistrarDadoCadastral,
  type GeradorDeId,
  type Mensageiro,
  type Relogio,
  type RepositorioDeFichas,
  type Transcritor,
} from '@produdoc/aplicacao';
import Fastify from 'fastify';
import { rotasDeFichas } from './adaptadores/entrada/http/rotas-fichas';
import { rotasDoWhatsApp } from './adaptadores/entrada/http/rotas-whatsapp';
import { tratarErro } from './adaptadores/entrada/http/tratador-de-erros';
import {
  GeradorDeUuid,
  RelogioDoSistema,
  RepositorioDeFichasEmMemoria,
} from './adaptadores/saida/infra';
import { MensageiroConsole } from './adaptadores/saida/mensageiro-console';
import { TranscritorIndisponivel } from './adaptadores/saida/transcritor-indisponivel';

export interface Dependencias {
  repositorio: RepositorioDeFichas;
  mensageiro: Mensageiro;
  transcritor: Transcritor;
  relogio: Relogio;
  ids: GeradorDeId;
  tokenDeVerificacaoWhatsApp: string;
  log: boolean;
}

/**
 * Raiz de composição: ÚNICO lugar que conhece adaptadores concretos.
 * Testes passam dublês por aqui; produção usa os padrões.
 */
export function montarApp(sobrescritas: Partial<Dependencias> = {}) {
  const d: Dependencias = {
    repositorio: new RepositorioDeFichasEmMemoria(),
    mensageiro: new MensageiroConsole(),
    transcritor: new TranscritorIndisponivel(),
    relogio: new RelogioDoSistema(),
    ids: new GeradorDeUuid(),
    tokenDeVerificacaoWhatsApp: process.env.WHATSAPP_VERIFY_TOKEN ?? 'dev',
    log: true,
    ...sobrescritas,
  };

  const app = Fastify({ logger: d.log });
  app.setErrorHandler(tratarErro);
  app.get('/saude', async () => ({ ok: true }));

  rotasDeFichas(app, {
    criarFicha: new CriarFicha(d.repositorio, d.ids, d.relogio),
    consultarFicha: new ConsultarFicha(d.repositorio),
    listarFichas: new ListarFichas(d.repositorio),
    atualizarDocumento: new AtualizarDocumento(d.repositorio, d.mensageiro, d.relogio),
    registrarDado: new RegistrarDadoCadastral(d.repositorio, d.relogio),
    confirmarDado: new ConfirmarDadoCadastral(d.repositorio, d.relogio),
    mudarEtapa: new MudarEtapa(d.repositorio, d.relogio),
    atribuirFicha: new AtribuirFicha(d.repositorio, d.relogio),
  });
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

  return { app, dependencias: d };
}

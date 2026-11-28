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
  type RegistroDeTranscricoes,
} from '@produdoc/aplicacao';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { rotasDeDebug } from './adaptadores/entrada/http/rotas-debug';
import { rotasDeFichas } from './adaptadores/entrada/http/rotas-fichas';
import { rotasDoWhatsApp } from './adaptadores/entrada/http/rotas-whatsapp';
import { exigirSessao, rotasDeSessao } from './adaptadores/entrada/http/sessao';
import { tratarErro } from './adaptadores/entrada/http/tratador-de-erros';
import { CifradorScrypt } from './adaptadores/saida/cifrador-scrypt';
import {
  GeradorDeUuid,
  RegistroDeTranscricoesEmMemoria,
  RelogioDoSistema,
  RepositorioDeFichasEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from './adaptadores/saida/infra';
import {
  MensageiroDeDesenvolvimento,
  TranscritorDeDesenvolvimento,
} from './adaptadores/saida/desenvolvimento/simulacoes';
import { MensageiroConsole } from './adaptadores/saida/mensageiro-console';
import { SessoesAssinadas } from './adaptadores/saida/sessoes-assinadas';
import { TranscritorFasterWhisper } from './adaptadores/saida/transcritor-faster-whisper';
import { TranscritorIndisponivel } from './adaptadores/saida/transcritor-indisponivel';
import { Diagnostico, type AdaptadorDiagnosticavel } from './desenvolvimento/diagnostico';
import { Conversas, Simulacoes } from './desenvolvimento/estado';
import { Rastreador } from './desenvolvimento/rastreamento';

export interface ConfigDoDebug {
  habilitado: boolean;
  token?: string;
  painelUrl: string;
  /** Por que está desligado (para o log), quando estiver. */
  motivo?: string;
}

/**
 * O painel de debug só liga com DEBUG_PAINEL=sim, fora de produção e com os dados fictícios ligados.
 * Em produção ele não existe, mesmo pedindo.
 */
export function configDoDebug(env: Record<string, string | undefined>): ConfigDoDebug {
  const painelUrl = env.DEBUG_PAINEL_URL ?? 'http://localhost:5173';
  const desligado = (motivo: string): ConfigDoDebug => ({ habilitado: false, painelUrl, motivo });
  if (env.DEBUG_PAINEL !== 'sim') return desligado('DEBUG_PAINEL diferente de "sim"');
  if (env.NODE_ENV === 'production') return desligado('NODE_ENV=production');
  if (env.DADOS_FICTICIOS === 'nao')
    return desligado('debug exige os dados fictícios (DADOS_FICTICIOS)');
  return { habilitado: true, painelUrl, ...(env.DEBUG_TOKEN ? { token: env.DEBUG_TOKEN } : {}) };
}

const SCRIPT_DE_TRANSCRICAO = fileURLToPath(
  new URL('../transcricao/transcrever.py', import.meta.url),
);

export function transcritorDoAmbiente(env: Record<string, string | undefined>): Transcritor {
  const { TRANSCRICAO_PYTHON: python, AUDIO_PASTA: pastaDeAudios } = env;
  if (!python || !pastaDeAudios) return new TranscritorIndisponivel();
  return new TranscritorFasterWhisper({ python, pastaDeAudios, script: SCRIPT_DE_TRANSCRICAO });
}

export interface Dependencias {
  repositorio: RepositorioDeFichas;
  usuarios: RepositorioDeUsuarios;
  trilha: TrilhaDeAuditoria;
  cifrador: CifradorDeSenha;
  sessoes: Sessoes;
  mensageiro: Mensageiro;
  transcritor: Transcritor;
  transcricoes: RegistroDeTranscricoes;
  relogio: Relogio;
  ids: GeradorDeId;
  tokenDeVerificacaoWhatsApp: string;
  log: boolean;
  debug: ConfigDoDebug;
  /** Como a persistência aparece no diagnóstico do debug (o servidor informa quando usa PostgreSQL). */
  diagnosticoDaPersistencia: AdaptadorDiagnosticavel;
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
    transcritor: transcritorDoAmbiente(process.env),
    transcricoes: new RegistroDeTranscricoesEmMemoria(),
    relogio,
    ids: new GeradorDeUuid(),
    tokenDeVerificacaoWhatsApp: process.env.WHATSAPP_VERIFY_TOKEN ?? 'dev',
    log: true,
    debug: { habilitado: false, painelUrl: 'http://localhost:5173' },
    diagnosticoDaPersistencia: {
      porta: 'persistência (fichas, usuários, trilha)',
      adaptador: 'memória',
      tipo: 'simulado',
      observacao: 'Sem DATABASE_URL: os dados se perdem ao reiniciar',
      verificar: async () => 'memória sempre disponível',
    },
    ...sobrescritas,
  };

  // Debug: troca mensageiro e transcritor por simulados e rastreia as portas. NUNCA em produção.
  const ferramentasDeDebug = d.debug.habilitado ? prepararDebug(d) : undefined;
  if (ferramentasDeDebug) Object.assign(d, ferramentasDeDebug.portas);

  const acesso = new AcessoAFichas(d.repositorio, d.trilha, d.relogio);

  const app = Fastify({ logger: d.log });
  app.setErrorHandler(tratarErro);
  app.get('/saude', async () => ({ ok: true }));

  // Públicas: login e webhook do WhatsApp (este terá assinatura da Meta na #8).
  rotasDeSessao(app, { entrar: new Entrar(d.usuarios, d.cifrador, d.sessoes) });
  const atender = new AtenderMensagemWhatsApp(
    d.repositorio,
    d.mensageiro,
    d.transcritor,
    d.transcricoes,
    d.ids,
    d.relogio,
  );
  rotasDoWhatsApp(app, { atender, tokenDeVerificacao: d.tokenDeVerificacaoWhatsApp });
  const atualizarDocumento = new AtualizarDocumento(acesso, d.mensageiro, d.relogio);

  // Painel: tudo exige sessão.
  void app.register(async (painel) => {
    exigirSessao(painel, new IdentificarSessao(d.usuarios, d.sessoes));
    rotasDeFichas(painel, {
      criarFicha: new CriarFicha(d.repositorio, d.ids, d.relogio),
      consultarFicha: new ConsultarFicha(acesso),
      listarFichas: new ListarFichas(d.repositorio),
      atualizarDocumento,
      registrarDado: new RegistrarDadoCadastral(acesso, d.relogio),
      confirmarDado: new ConfirmarDadoCadastral(acesso, d.relogio),
      mudarEtapa: new MudarEtapa(acesso, d.relogio),
      atribuirFicha: new AtribuirFicha(acesso, d.usuarios, d.relogio),
      listarAcessos: new ListarAcessosDaFicha(acesso, d.trilha),
    });
  });

  if (ferramentasDeDebug) {
    rotasDeDebug(app, {
      ...ferramentasDeDebug.estado,
      atender,
      atualizarDocumento,
      repositorio: d.repositorio,
      painelUrl: d.debug.painelUrl,
      ...(d.debug.token ? { token: d.debug.token } : {}),
    });
  }

  return { app, dependencias: d, debug: ferramentasDeDebug?.estado };
}

function prepararDebug(d: Dependencias) {
  const simulacoes = new Simulacoes();
  const conversas = new Conversas();
  const rastreador = new Rastreador();
  const transcritor = new TranscritorDeDesenvolvimento(simulacoes);
  const diagnostico = new Diagnostico([
    d.diagnosticoDaPersistencia,
    {
      porta: 'mensageiro (WhatsApp)',
      adaptador: 'desenvolvimento: guarda as respostas, não envia',
      tipo: 'simulado',
      observacao:
        'Adaptador real de WhatsApp (Evolution API, #8) ainda não implementado; nada é enviado de verdade',
    },
    {
      porta: 'transcritor de áudio',
      adaptador: 'desenvolvimento: devolve o texto informado no debug',
      tipo: 'simulado',
      observacao: 'O adaptador real (faster-whisper) não é usado com o debug ligado',
    },
    {
      porta: 'sessões do painel',
      adaptador: 'token assinado (HMAC)',
      tipo: 'real',
      ...(process.env.SESSAO_SEGREDO
        ? {}
        : { observacao: 'SESSAO_SEGREDO ausente: segredo temporário' }),
      verificar: async () => {
        const { token } = await d.sessoes.emitir('verificacao-debug');
        if ((await d.sessoes.validar(token)) !== 'verificacao-debug')
          throw new Error('token emitido não validou');
        return 'emite e valida tokens';
      },
    },
    {
      porta: 'cifrador de senha',
      adaptador: 'scrypt',
      tipo: 'real',
      verificar: async () => {
        const cifrada = await d.cifrador.cifrar('verificacao');
        if (!(await d.cifrador.conferir('verificacao', cifrada)))
          throw new Error('senha cifrada não conferiu');
        return 'cifra e confere';
      },
    },
  ]);
  return {
    estado: { simulacoes, conversas, rastreador, diagnostico, audios: transcritor },
    portas: {
      repositorio: rastreador.rastrear('fichas', d.repositorio),
      usuarios: rastreador.rastrear('usuarios', d.usuarios),
      trilha: rastreador.rastrear('trilha', d.trilha),
      mensageiro: rastreador.rastrear(
        'mensageiro',
        new MensageiroDeDesenvolvimento(simulacoes, conversas),
      ),
      transcritor: rastreador.rastrear('transcritor', transcritor),
    },
  };
}

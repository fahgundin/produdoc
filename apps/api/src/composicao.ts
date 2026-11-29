import { randomBytes } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  AcessoAFichas,
  AcrescentarItemAoChecklist,
  CadastrarInstituicao,
  ConsultarMinhaInstituicao,
  ListarInstituicoes,
  ReencaminharLead,
  RotearLead,
  type LocalizadorDeMunicipio,
  type BuscaDeUnidades,
  type ReferenciaDeMunicipios,
  type RepositorioDeUnidades,
  SEM_BUSCA_DE_UNIDADES,
  CadastrarUnidade,
  AtualizarUnidade,
  PublicarUnidade,
  RetirarUnidade,
  ListarUnidades,
  ConsultarUnidade,
  BuscarUnidadesExternas,
  IndicadorDeUnidades,
  IndicarUnidadesParaPendencia,
  type RepositorioDeInstituicoes,
  AlterarAcaoDeRegularizacao,
  ConsultarAndamentoDasAcoes,
  CriarAcaoDeRegularizacao,
  MudarEstadoDaAcao,
  AlterarImpedimento,
  ConsultarResumoDeImpedimentos,
  MudarEstadoDoImpedimento,
  RegistrarImpedimento,
  RegistrarAvaliacaoAmbiental,
  RegistrarVerificacaoAmbiental,
  ListarAvaliacoesAmbientais,
  ConsultarResumoDasAvaliacoesAmbientais,
  AlterarItemDoChecklist,
  AlterarSituacaoDoModelo,
  AlterarSituacaoDoRequisito,
  AtenderMensagemWhatsApp,
  AssumirLead,
  AtribuirFicha,
  AtribuirLead,
  DescartarLead,
  ListarColegas,
  ListarLeads,
  AtualizarDocumento,
  ChecarEmbargoDaFicha,
  EnviarRespostas,
  POLITICA_PADRAO_DE_TENTATIVAS,
  ProcessarEntrada,
  type CaixaDeEntrada,
  type CaixaDeSaida,
  type PoliticaDeTentativas,
  CadastrarModelo,
  CadastrarRequisito,
  ConfirmarDadoCadastral,
  ConsultarFicha,
  ConsultarModelo,
  ConsultarOrientacao,
  ConsultarVersaoDaOrientacao,
  CriarOrientacao,
  ListarOrientacoes,
  OrientadorDePendencias,
  OrientarPendenciaDaFicha,
  PublicarOrientacao,
  RedigirOrientacao,
  RetirarOrientacao,
  ConsultarRequisito,
  CriarFicha,
  EnviarBoasVindas,
  DispensarItemDoChecklist,
  Entrar,
  IdentificarSessao,
  ListarAcessosDaFicha,
  ListarFichas,
  PreverAplicabilidade,
  ListarModelos,
  ListarRequisitos,
  MontadorDeChecklist,
  MontarChecklistDaFicha,
  MudarEtapa,
  ReativarItemDoChecklist,
  RegistrarDadoCadastral,
  RevisarDadoCadastral,
  type LeituraDeAudio,
  RegistrarRelatoDoAgricultor,
  ResponderAoAgricultor,
  DevolverAoBot,
  ExportarFicha,
  RevisarModelo,
  RevisarRequisito,
  type CifradorDeSenha,
  type ConsentimentoDeConsulta,
  type ConsultaDeEmbargos,
  type ExtratorDeDados,
  type PoliticaDeProvedorDeValidacao,
  type ValidadorDeCadastro,
  ValidarCadastro,
  type PoliticaDeExtracaoExterna,
  type PoliticaDeChecagemDeEmbargo,
  type DescarteDeAudio,
  type ArmazemDeMidia,
  type LeitorDeDocumento,
  SEM_LEITOR,
  SEM_DOWNLOAD,
  type GeradorDeId,
  type Mensageiro,
  type Relogio,
  type RepositorioDeFichas,
  type RepositorioDeRequisitos,
  type RepositorioDeUsuarios,
  type Sessoes,
  type Transcritor,
  SEM_CLASSIFICADOR,
  type ClassificadorDeIntencao,
  type TrilhaDeAuditoria,
  type RegistroDeTranscricoes,
} from '@produdoc/aplicacao';
import Fastify, { type FastifyBaseLogger } from 'fastify';
import { aceitarCorpoJsonVazio } from './adaptadores/entrada/http/corpo-json';
import { rotasDeAcoes } from './adaptadores/entrada/http/rotas-acoes';
import { rotasDeImpedimentos } from './adaptadores/entrada/http/rotas-impedimentos';
import { rotasDeAvaliacoesAmbientais } from './adaptadores/entrada/http/rotas-avaliacoes-ambientais';
import { rotasDeDebug } from './adaptadores/entrada/http/rotas-debug';
import { rotasDoCatalogo } from './adaptadores/entrada/http/rotas-catalogo';
import { rotasDasOrientacoes } from './adaptadores/entrada/http/rotas-orientacoes';
import { rotasDoChecklist } from './adaptadores/entrada/http/rotas-checklist';
import { rotasDeFichas } from './adaptadores/entrada/http/rotas-fichas';
import { rotasDeLeads } from './adaptadores/entrada/http/rotas-leads';
import { rotasDeInstituicoes } from './adaptadores/entrada/http/rotas-instituicoes';
import { LocalizadorPorSedeMunicipal } from './adaptadores/saida/localizacao/localizador-por-sede';
import { ReferenciaPorSedeMunicipal } from './adaptadores/saida/localizacao/referencia-por-sede';
import { rotasDasUnidades } from './adaptadores/entrada/http/rotas-unidades';
import { registrarResultado, rotasDoWhatsApp } from './adaptadores/entrada/http/rotas-whatsapp';
import { exigirSessao, rotasDeSessao } from './adaptadores/entrada/http/sessao';
import { GeradorDeCsv } from './adaptadores/saida/exportacao/csv';
import { GeradorDePdf } from './adaptadores/saida/exportacao/pdf';
import { tratarErro } from './adaptadores/entrada/http/tratador-de-erros';
import { ArmazemDeMidiaEvolution } from './adaptadores/saida/armazem-de-midia-evolution';
import { ClassificadorLocal } from './adaptadores/saida/classificador-local';
import { LeitorDeDocumentoOcr } from './adaptadores/saida/leitor-de-documento-ocr';
import { DescarteDeAudioLocal, LeituraDeAudioLocal } from './adaptadores/saida/audios-locais';
import { CifradorScrypt } from './adaptadores/saida/cifrador-scrypt';
import {
  CaixaDeEntradaEmMemoria,
  CaixaDeSaidaEmMemoria,
  GeradorDeUuid,
  RegistroDeTranscricoesEmMemoria,
  RelogioDoSistema,
  RepositorioDeFichasEmMemoria,
  RepositorioDeInstituicoesEmMemoria,
  RepositorioDeUnidadesEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from './adaptadores/saida/infra';
import {
  MensageiroDeDesenvolvimento,
  TranscritorDeDesenvolvimento,
} from './adaptadores/saida/desenvolvimento/simulacoes';
import {
  ConsultaDeEmbargosEmArquivo,
  IDADE_MAXIMA_PADRAO_DIAS,
} from './adaptadores/saida/embargos-ibama/consulta-em-arquivo';
import { PoliticaDeEmbargoDeDemonstracao } from './adaptadores/saida/politica-de-embargo';
import { SemConsentimentoRegistrado } from './adaptadores/saida/sem-consentimento-registrado';
import { MensageiroConsole } from './adaptadores/saida/mensageiro-console';
import { MensageiroEvolution } from './adaptadores/saida/mensageiro-evolution';
import { MensageiroRestrito } from './adaptadores/saida/mensageiro-restrito';
import { numerosPermitidosDoAmbiente, type NumeroPermitido } from './numeros-permitidos';
import { SessoesAssinadas } from './adaptadores/saida/sessoes-assinadas';
import { TranscritorEmFila } from './adaptadores/saida/transcritor-em-fila';
import { TranscritorFasterWhisper } from './adaptadores/saida/transcritor-faster-whisper';
import { criarClienteAnthropic } from './adaptadores/saida/cliente-anthropic';
import {
  ExtratorComClaude,
  LIMITES_PADRAO,
  MODELO_PADRAO,
} from './adaptadores/saida/extrator-com-claude';
import { ExtratorComReserva } from './adaptadores/saida/extrator-com-reserva';
import { ExtratorPorRegras } from './adaptadores/saida/extrator-por-regras';
import { PoliticaDeValidacaoDeDemonstracao } from './adaptadores/saida/politica-de-validacao';
import {
  LIMITES_DA_VALIDACAO,
  MODELO_PADRAO_DE_VALIDACAO,
  ValidadorComClaude,
} from './adaptadores/saida/validador-com-claude';
import { ValidadorComReserva } from './adaptadores/saida/validador-com-reserva';
import { ValidadorPorRegras } from './adaptadores/saida/validador-por-regras';
import { PoliticaDeExtracaoExternaDeDemonstracao } from './adaptadores/saida/politica-de-extracao-externa';
import { TranscritorIndisponivel } from './adaptadores/saida/transcritor-indisponivel';
import { Diagnostico, type AdaptadorDiagnosticavel } from './desenvolvimento/diagnostico';
import { Conversas, Simulacoes } from './desenvolvimento/estado';
import { Rastreador } from './desenvolvimento/rastreamento';

export interface ConfigDoDebug {
  habilitado: boolean;
  token?: string;
  painelUrl: string;
  /** Porta do listener de debug (`DEBUG_PORTA`, padrão 3334), só em 127.0.0.1: o `Host` precisa bater com ela. */
  porta?: number;
  /** Por que está desligado (para o log), quando estiver. */
  motivo?: string;
}

/** Porta padrão do listener de debug (a API principal usa a 3333). */
export const PORTA_PADRAO_DO_DEBUG = 3334;

/** Valores de `NODE_ENV` em que o debug pode ligar. Ausente (ou qualquer outro valor) = desligado. */
export const AMBIENTES_COM_DEBUG = ['development', 'test'] as const;

/**
 * O painel de debug só liga com DEBUG_PAINEL=sim, `NODE_ENV` na lista de permissão (`development` ou `test`;
 * `pnpm dev` define `development`), dados fictícios ligados e, havendo DATABASE_URL, a permissão explícita
 * DEBUG_PERMITIR_BANCO=sim. Em produção ele não existe, mesmo pedindo.
 */
export function configDoDebug(env: Record<string, string | undefined>): ConfigDoDebug {
  const painelUrl = env.DEBUG_PAINEL_URL ?? 'http://localhost:5173';
  const porta = Number(env.DEBUG_PORTA ?? PORTA_PADRAO_DO_DEBUG);
  const portaDaApi = Number(env.PORTA ?? 3333);
  const desligado = (motivo: string): ConfigDoDebug => ({ habilitado: false, painelUrl, motivo });
  if (env.DEBUG_PAINEL !== 'sim') return desligado('DEBUG_PAINEL diferente de "sim"');
  if (!Number.isInteger(porta) || porta < 1 || porta > 65535)
    return desligado(`DEBUG_PORTA inválida: ${env.DEBUG_PORTA}`);
  if (porta === portaDaApi)
    return desligado('DEBUG_PORTA não pode ser a mesma porta da API (PORTA)');
  if (!(AMBIENTES_COM_DEBUG as readonly (string | undefined)[]).includes(env.NODE_ENV))
    return desligado(
      `NODE_ENV=${env.NODE_ENV ?? '(ausente)'}: o debug só liga com NODE_ENV=development ou test`,
    );
  if (env.DADOS_FICTICIOS === 'nao')
    return desligado('debug exige os dados fictícios (DADOS_FICTICIOS)');
  if (env.DATABASE_URL && env.DEBUG_PERMITIR_BANCO !== 'sim')
    return desligado('com DATABASE_URL o debug exige DEBUG_PERMITIR_BANCO=sim');
  return {
    habilitado: true,
    painelUrl,
    porta,
    ...(env.DEBUG_TOKEN ? { token: env.DEBUG_TOKEN } : {}),
  };
}

/** `WHATSAPP_MODO`: `console` (padrão, nada é enviado) ou `evolution`. Configuração incompleta não sobe. */
export function mensageiroDoAmbiente(
  env: Record<string, string | undefined>,
  relogio: Relogio,
): Mensageiro {
  const modo = env.WHATSAPP_MODO || 'console';
  if (modo === 'console') return new MensageiroConsole();
  if (modo !== 'evolution') throw new Error('WHATSAPP_MODO deve ser "console" ou "evolution"');
  const exigir = (nome: string) => {
    const valor = env[nome];
    if (!valor) throw new Error(`WHATSAPP_MODO=evolution exige ${nome}`);
    return valor;
  };
  exigir('EVOLUTION_WEBHOOK_SECRET');
  const evolution = new MensageiroEvolution(
    {
      url: exigir('EVOLUTION_URL'),
      apiKey: exigir('EVOLUTION_API_KEY'),
      instancia: exigir('EVOLUTION_INSTANCIA'),
    },
    { relogio, esperar, aleatorio: Math.random },
  );
  return new MensageiroRestrito(evolution, numerosPermitidosDoAmbiente(env));
}

export function armazemDoAmbiente(env: Record<string, string | undefined>): ArmazemDeMidia {
  const { EVOLUTION_URL: url, EVOLUTION_API_KEY: apiKey, EVOLUTION_INSTANCIA: instancia } = env;
  const pastaDeAudios = env.AUDIO_PASTA;
  if (env.WHATSAPP_MODO !== 'evolution' || !url || !apiKey || !instancia || !pastaDeAudios) {
    return SEM_DOWNLOAD;
  }
  const pastaDeDocumentos = env.DOCUMENTOS_PASTA;
  return new ArmazemDeMidiaEvolution({
    url,
    apiKey,
    instancia,
    pastaDeAudios,
    ...(pastaDeDocumentos ? { pastaDeDocumentos } : {}),
  });
}

const SCRIPT_DE_TRANSCRICAO = fileURLToPath(
  new URL('../transcricao/transcrever.py', import.meta.url),
);

export function transcritorDoAmbiente(env: Record<string, string | undefined>): Transcritor {
  const { TRANSCRICAO_PYTHON: python, AUDIO_PASTA: pastaDeAudios } = env;
  if (!python || !pastaDeAudios) return new TranscritorIndisponivel();
  return new TranscritorFasterWhisper({ python, pastaDeAudios, script: SCRIPT_DE_TRANSCRICAO });
}

const SCRIPT_DE_INTENCAO = fileURLToPath(new URL('../intencao/classificar.py', import.meta.url));

export function classificadorDoAmbiente(
  env: Record<string, string | undefined>,
): ClassificadorDeIntencao {
  const { CLASSIFICADOR_PYTHON: python, CLASSIFICADOR_MODELO: modelo } = env;
  if (!python || !modelo) return SEM_CLASSIFICADOR;
  return new ClassificadorLocal({ python, modelo, script: SCRIPT_DE_INTENCAO });
}

export interface Dependencias {
  classificador: ClassificadorDeIntencao;
  repositorio: RepositorioDeFichas;
  requisitos: RepositorioDeRequisitos;
  /** Instituições que recebem leads (#27). */
  instituicoes: RepositorioDeInstituicoes;
  /** Coordenada do WhatsApp → município (#27). */
  localizador: LocalizadorDeMunicipio;
  /** Unidades de atendimento onde resolver as pendências (#55). */
  unidades: RepositorioDeUnidades;
  /** Ponto de cada município para medir a proximidade das unidades (#55). */
  referenciaDeMunicipios: ReferenciaDeMunicipios;
  /** Busca de unidades em fonte externa (#55); nenhum provedor adotado por padrão. */
  buscaDeUnidades: BuscaDeUnidades;
  usuarios: RepositorioDeUsuarios;
  trilha: TrilhaDeAuditoria;
  cifrador: CifradorDeSenha;
  sessoes: Sessoes;
  mensageiro: Mensageiro;
  consultaDeEmbargos: ConsultaDeEmbargos;
  consentimento: ConsentimentoDeConsulta;
  politicaDeEmbargo: PoliticaDeChecagemDeEmbargo;
  /** Config dos embargos, lida uma vez (o servidor também a usa para montar a consulta e a recarga). */
  embargos: ConfigDosEmbargos;
  transcritor: Transcritor;
  transcricoes: RegistroDeTranscricoes;
  leituraDeAudio: LeituraDeAudio;
  /** Extrator local (regras): vale para toda ficha. */
  extrator: ExtratorDeDados;
  descarte: DescarteDeAudio;
  midia: ArmazemDeMidia;
  leitor: LeitorDeDocumento;
  validador: ValidadorDeCadastro;
  politicaDeValidacao: PoliticaDeProvedorDeValidacao;
  /** Extrator de terceiros (Claude): só para a ficha que a política permitir. Ausente = desligado. */
  extratorExterno: ExtratorDeDados | undefined;
  politicaDeExtracaoExterna: PoliticaDeExtracaoExterna;
  /** Mensagens recebidas, gravadas antes do 200 do webhook (#47). Em memória sem `DATABASE_URL`. */
  caixaDeEntrada: CaixaDeEntrada;
  /** Respostas ao agricultor, gravadas antes do envio (#47). */
  caixaDeSaida: CaixaDeSaida;
  tentativas: ConfigDasTentativas;
  leads: ConfigDosLeads;
  relogio: Relogio;
  ids: GeradorDeId;
  /** Segredo que a Evolution manda no cabeçalho `x-webhook-secret`; vazio recusa tudo. */
  segredoDoWebhookWhatsApp: string;
  /** Quem o WhatsApp atende (`WHATSAPP_NUMEROS_PERMITIDOS`, obrigatória com a Evolution). */
  numeroPermitido: NumeroPermitido;
  log: boolean;
  debug: ConfigDoDebug;
  /** Como a persistência aparece no diagnóstico do debug (o servidor informa quando usa PostgreSQL). */
  diagnosticoDaPersistencia: AdaptadorDiagnosticavel;
}

export interface ConfigDasTentativas {
  politica: PoliticaDeTentativas;
  /** `ENTRADA_VARREDURA_SEGUNDOS`: de quanto em quanto tempo o worker olha as caixas (padrão 30). */
  varreduraMs: number;
  /** `ENTRADA_SIMULTANEAS`: quantas famílias são atendidas ao mesmo tempo (padrão 2). */
  simultaneas: number;
  avisos: string[];
}

/**
 * Lê as variáveis das novas tentativas do WhatsApp (#47). Inteiro menor que 1, vazio ou não numérico é
 * recusado e vira o padrão.
 */
export function configDasTentativas(env: Record<string, string | undefined>): ConfigDasTentativas {
  const avisos: string[] = [];
  const inteiro = (nome: string, padrao: number) => {
    const bruto = env[nome];
    if (bruto === undefined || bruto === '') return padrao;
    const n = Number(bruto);
    if (Number.isInteger(n) && n >= 1) return n;
    avisos.push(`${nome}="${bruto}" é inválido (inteiro maior ou igual a 1): usando ${padrao}.`);
    return padrao;
  };
  const p = POLITICA_PADRAO_DE_TENTATIVAS;
  return {
    politica: {
      maxTentativas: inteiro('ENTRADA_MAX_TENTATIVAS', p.maxTentativas),
      intervaloBaseMs: inteiro('ENTRADA_INTERVALO_SEGUNDOS', p.intervaloBaseMs / 1000) * 1000,
      intervaloMaximoMs: p.intervaloMaximoMs,
      travaMs: inteiro('ENTRADA_TRAVA_SEGUNDOS', p.travaMs / 1000) * 1000,
    },
    varreduraMs: inteiro('ENTRADA_VARREDURA_SEGUNDOS', 30) * 1000,
    simultaneas: inteiro('ENTRADA_SIMULTANEAS', 2),
    avisos,
  };
}

export interface ConfigDosLeads {
  /** `LEADS_DIAS_SEM_RESPONSAVEL`: a caixa de leads destaca quem espera mais que isso (padrão 3). */
  diasSemResponsavel: number;
  avisos: string[];
}

export function configDosLeads(env: Record<string, string | undefined>): ConfigDosLeads {
  const padrao = 3;
  const bruto = env.LEADS_DIAS_SEM_RESPONSAVEL;
  if (bruto === undefined || bruto === '') return { diasSemResponsavel: padrao, avisos: [] };
  const n = Number(bruto);
  if (Number.isInteger(n) && n >= 1) return { diasSemResponsavel: n, avisos: [] };
  return {
    diasSemResponsavel: padrao,
    avisos: [
      `LEADS_DIAS_SEM_RESPONSAVEL="${bruto}" é inválido (inteiro maior ou igual a 1): usando ${padrao}.`,
    ],
  };
}

export interface ConfigDosEmbargos {
  /** `EMBARGOS_CHECAGEM=sim`: só demonstração, só ficha fictícia (#45). Desligada por padrão. */
  checagemLigada: boolean;
  /** `EMBARGOS_IDADE_MAXIMA_DIAS`: base mais velha que isso responde 503 (padrão 30). */
  idadeMaximaDias: number;
  /** `EMBARGOS_RECARGA_MINUTOS`: de quanto em quanto tempo a API confere o arquivo (padrão 60). */
  recargaMinutos: number;
  /** Valores inválidos recusados (o padrão foi usado no lugar). */
  avisos: string[];
}

export const RECARGA_PADRAO_MINUTOS = 60;

/** Lê as variáveis dos embargos. Inteiro menor que 1, vazio ou não numérico é recusado e vira o padrão. */
export function configDosEmbargos(env: Record<string, string | undefined>): ConfigDosEmbargos {
  const avisos: string[] = [];
  const inteiro = (nome: string, padrao: number) => {
    const bruto = env[nome];
    if (bruto === undefined || bruto === '') return padrao;
    const n = Number(bruto);
    if (Number.isInteger(n) && n >= 1) return n;
    avisos.push(`${nome}="${bruto}" é inválido (inteiro maior ou igual a 1): usando ${padrao}.`);
    return padrao;
  };
  return {
    checagemLigada: env.EMBARGOS_CHECAGEM === 'sim',
    idadeMaximaDias: inteiro('EMBARGOS_IDADE_MAXIMA_DIAS', IDADE_MAXIMA_PADRAO_DIAS),
    recargaMinutos: inteiro('EMBARGOS_RECARGA_MINUTOS', RECARGA_PADRAO_MINUTOS),
    avisos,
  };
}

/** Base de embargos indexada por `embargos:atualizar`; o caminho padrão não depende do diretório atual. */
export const caminhoDaBaseDeEmbargos = () =>
  process.env.EMBARGOS_BASE_ARQUIVO ??
  fileURLToPath(new URL('../dados/embargos-ibama.json', import.meta.url));

/** Sem SESSAO_SEGREDO (dev), gera um segredo por execução: as sessões caem ao reiniciar. */
const segredoDaSessao = () => process.env.SESSAO_SEGREDO ?? randomBytes(48).toString('base64url');

/**
 * O extrator padrão é o por regras (determinístico, sem rede). O Claude (externo) só liga com
 * ANTHROPIC_API_KEY **e** EXTRACAO_COM_CLAUDE=sim: a fala do agricultor vai a um terceiro, e o
 * consentimento registrado (#9) ainda não existe. Mesmo ligado, só é usado para ficha fictícia
 * (PoliticaDeExtracaoExternaDeDemonstracao) e cai nas regras se falhar (docs/adr/0008).
 */
const extracaoComClaudeLigada = () =>
  Boolean(process.env.ANTHROPIC_API_KEY) && process.env.EXTRACAO_COM_CLAUDE === 'sim';

function extratorExternoPadrao(
  relogio: Relogio,
  regras: ExtratorDeDados,
  aoFalhar: (erro: unknown) => void,
): ExtratorDeDados | undefined {
  if (!extracaoComClaudeLigada()) return undefined;
  const chave = process.env.ANTHROPIC_API_KEY!;
  const limiteDiario = Number(process.env.ANTHROPIC_LIMITE_DIARIO);
  const claude = new ExtratorComClaude(
    criarClienteAnthropic(chave),
    relogio,
    {
      ...LIMITES_PADRAO,
      ...(Number.isInteger(limiteDiario) && limiteDiario > 0
        ? { chamadasPorDia: limiteDiario }
        : {}),
    },
    process.env.ANTHROPIC_MODELO || MODELO_PADRAO,
  );
  return new ExtratorComReserva(claude, regras, aoFalhar);
}

/**
 * Validador do cadastro (#26, ADR 0012): por regras (determinístico, sem rede). O Claude só liga com
 * ANTHROPIC_API_KEY **e** VALIDACAO_COM_CLAUDE=sim, e mesmo ligado só recebe ficha que a política
 * permite (hoje, fictícia). Se falhar, as regras respondem.
 */
const validacaoComClaudeLigada = () =>
  Boolean(process.env.ANTHROPIC_API_KEY) && process.env.VALIDACAO_COM_CLAUDE === 'sim';

function validadorPadrao(relogio: Relogio, aoFalhar: (erro: unknown) => void): ValidadorDeCadastro {
  const regras = new ValidadorPorRegras();
  const chave = process.env.ANTHROPIC_API_KEY;
  if (!chave || !validacaoComClaudeLigada()) return regras;
  const limiteDiario = Number(process.env.ANTHROPIC_LIMITE_DIARIO);
  const claude = new ValidadorComClaude(
    criarClienteAnthropic(chave),
    relogio,
    {
      ...LIMITES_DA_VALIDACAO,
      ...(Number.isInteger(limiteDiario) && limiteDiario > 0
        ? { chamadasPorDia: limiteDiario }
        : {}),
    },
    process.env.ANTHROPIC_MODELO || MODELO_PADRAO_DE_VALIDACAO,
  );
  return new ValidadorComReserva(claude, regras, aoFalhar);
}

/**
 * Raiz de composição: ÚNICO lugar que conhece adaptadores concretos.
 * Testes passam dublês por aqui; produção usa os padrões.
 */
export function montarApp(sobrescritas: Partial<Dependencias> = {}) {
  const relogio = sobrescritas.relogio ?? new RelogioDoSistema();
  const registro: { log?: FastifyBaseLogger } = {};
  const regras = new ExtratorPorRegras();
  const configEmbargos = sobrescritas.embargos ?? configDosEmbargos(process.env);
  const d: Dependencias = {
    extrator: sobrescritas.extrator ?? regras,
    extratorExterno:
      'extratorExterno' in sobrescritas
        ? sobrescritas.extratorExterno
        : extratorExternoPadrao(relogio, regras, (erro) =>
            // Só o tipo do erro: a mensagem do provedor pode ecoar trecho da fala.
            registro.log?.warn(
              { erro: erro instanceof Error ? erro.name : 'desconhecido' },
              'extração com modelo falhou; usando regras',
            ),
          ),
    politicaDeExtracaoExterna: new PoliticaDeExtracaoExternaDeDemonstracao(),
    validador:
      sobrescritas.validador ??
      validadorPadrao(relogio, (erro) =>
        registro.log?.warn(
          { erro: erro instanceof Error ? erro.name : 'desconhecido' },
          'validação com modelo falhou; usando regras',
        ),
      ),
    politicaDeValidacao: new PoliticaDeValidacaoDeDemonstracao(),
    caixaDeEntrada: new CaixaDeEntradaEmMemoria(),
    caixaDeSaida: new CaixaDeSaidaEmMemoria(),
    tentativas: configDasTentativas(process.env),
    leads: configDosLeads(process.env),
    repositorio: new RepositorioDeFichasEmMemoria(),
    requisitos: new RepositorioDeRequisitosEmMemoria(),
    instituicoes: new RepositorioDeInstituicoesEmMemoria(),
    localizador: new LocalizadorPorSedeMunicipal(),
    unidades: new RepositorioDeUnidadesEmMemoria(),
    referenciaDeMunicipios: new ReferenciaPorSedeMunicipal(),
    buscaDeUnidades: SEM_BUSCA_DE_UNIDADES,
    usuarios: new RepositorioDeUsuariosEmMemoria(),
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    cifrador: new CifradorScrypt(),
    sessoes: new SessoesAssinadas(segredoDaSessao(), relogio),
    mensageiro: sobrescritas.mensageiro ?? mensageiroDoAmbiente(process.env, relogio),
    consultaDeEmbargos: new ConsultaDeEmbargosEmArquivo(caminhoDaBaseDeEmbargos(), {
      idadeMaximaDias: configEmbargos.idadeMaximaDias,
      agora: () => relogio.agora(),
    }),
    consentimento: new SemConsentimentoRegistrado(),
    politicaDeEmbargo: new PoliticaDeEmbargoDeDemonstracao(configEmbargos.checagemLigada),
    embargos: configEmbargos,
    transcritor: transcritorDoAmbiente(process.env),
    classificador: classificadorDoAmbiente(process.env),
    transcricoes: new RegistroDeTranscricoesEmMemoria(),
    leituraDeAudio: new LeituraDeAudioLocal(process.env.AUDIO_PASTA),
    descarte: new DescarteDeAudioLocal(process.env.AUDIO_PASTA),
    midia: armazemDoAmbiente(process.env),
    leitor: process.env.DOCUMENTOS_PASTA
      ? new LeitorDeDocumentoOcr(process.env.DOCUMENTOS_PASTA)
      : SEM_LEITOR,
    relogio,
    ids: new GeradorDeUuid(),
    segredoDoWebhookWhatsApp: process.env.EVOLUTION_WEBHOOK_SECRET ?? '',
    numeroPermitido: sobrescritas.numeroPermitido ?? numerosPermitidosDoAmbiente(process.env),
    log: true,
    debug: { habilitado: false, painelUrl: 'http://localhost:5173' },
    diagnosticoDaPersistencia: {
      porta: 'persistência (fichas, catálogo, instituições, unidades, usuários, trilha)',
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
  const montador = new MontadorDeChecklist(d.requisitos);

  const app = Fastify({ logger: d.log });
  registro.log = app.log;
  for (const aviso of d.embargos.avisos) app.log.warn(aviso);
  for (const aviso of d.tentativas.avisos) app.log.warn(aviso);
  for (const aviso of d.leads.avisos) app.log.warn(aviso);
  app.setErrorHandler(tratarErro);
  app.get('/saude', async () => ({ ok: true }));
  aceitarCorpoJsonVazio(app);

  // Sem sessão: login e webhook do WhatsApp (este exige o segredo da Evolution).
  rotasDeSessao(app, { entrar: new Entrar(d.usuarios, d.cifrador, d.sessoes) });
  const respostas = new EnviarRespostas(
    d.caixaDeSaida,
    d.mensageiro,
    d.repositorio,
    d.relogio,
    d.tentativas.politica,
  );
  const rotear = new RotearLead(d.repositorio, d.instituicoes, d.usuarios, d.mensageiro, d.relogio);
  const atender = new AtenderMensagemWhatsApp(
    d.repositorio,
    d.mensageiro,
    new TranscritorEmFila(d.transcritor),
    d.transcricoes,
    d.descarte,
    d.ids,
    d.relogio,
    new RegistrarRelatoDoAgricultor(
      d.repositorio,
      d.extrator,
      d.relogio,
      d.extratorExterno
        ? { extrator: d.extratorExterno, politica: d.politicaDeExtracaoExterna }
        : undefined,
    ),
    new ValidarCadastro(d.repositorio, d.validador, d.politicaDeValidacao, d.relogio),
    // No debug o áudio é simulado: nada é baixado da Evolution.
    d.debug.habilitado ? SEM_DOWNLOAD : d.midia,
    d.debug.habilitado ? SEM_LEITOR : d.leitor,
    respostas,
    montador,
    d.debug.habilitado ? SEM_CLASSIFICADOR : d.classificador,
    rotear,
    d.localizador,
  );
  const entradas = new ProcessarEntrada(
    d.caixaDeEntrada,
    atender,
    d.relogio,
    d.tentativas.politica,
    d.tentativas.simultaneas,
  );
  const webhook = rotasDoWhatsApp(app, {
    processar: entradas,
    segredo: d.segredoDoWebhookWhatsApp,
    permitido: d.numeroPermitido,
  });
  app.addHook('onClose', webhook.ocioso);
  const atualizarDocumento = new AtualizarDocumento(acesso, d.mensageiro, d.relogio);

  // Painel: tudo exige sessão.
  void app.register(async (painel) => {
    exigirSessao(painel, new IdentificarSessao(d.usuarios, d.sessoes));
    rotasDeFichas(painel, {
      criarFicha: new CriarFicha(d.repositorio, d.ids, d.relogio, montador),
      enviarBoasVindas: new EnviarBoasVindas(acesso, d.mensageiro, d.relogio),
      consultarFicha: new ConsultarFicha(acesso),
      listarFichas: new ListarFichas(d.repositorio),
      atualizarDocumento,
      registrarDado: new RegistrarDadoCadastral(acesso, d.relogio, montador),
      revisarDado: new RevisarDadoCadastral(acesso, d.leituraDeAudio, d.relogio),
      confirmarDado: new ConfirmarDadoCadastral(acesso, d.relogio, montador),
      mudarEtapa: new MudarEtapa(acesso, d.relogio),
      atribuirFicha: new AtribuirFicha(acesso, d.usuarios, d.relogio),
      responderAoAgricultor: new ResponderAoAgricultor(acesso, d.mensageiro, d.relogio),
      devolverAoBot: new DevolverAoBot(acesso, d.relogio),
      listarAcessos: new ListarAcessosDaFicha(acesso, d.trilha),
      exportarFicha: new ExportarFicha(
        acesso,
        { pdf: new GeradorDePdf(), csv: new GeradorDeCsv() },
        d.relogio,
      ),
      checarEmbargo: new ChecarEmbargoDaFicha(
        acesso,
        d.repositorio,
        d.consultaDeEmbargos,
        d.consentimento,
        d.relogio,
        d.politicaDeEmbargo,
      ),
    });
    rotasDeLeads(painel, {
      listarLeads: new ListarLeads(d.repositorio, d.relogio, d.leads.diasSemResponsavel),
      assumirLead: new AssumirLead(acesso, d.relogio),
      atribuirLead: new AtribuirLead(acesso, d.usuarios, d.relogio),
      descartarLead: new DescartarLead(acesso, d.relogio),
      listarColegas: new ListarColegas(d.usuarios),
    });
    rotasDeInstituicoes(painel, {
      cadastrarInstituicao: new CadastrarInstituicao(d.instituicoes, d.usuarios, d.ids, d.relogio),
      consultarMinhaInstituicao: new ConsultarMinhaInstituicao(d.instituicoes),
      listarInstituicoes: new ListarInstituicoes(d.instituicoes),
      reencaminharLead: new ReencaminharLead(acesso, d.instituicoes, d.mensageiro, d.relogio),
    });
    rotasDoChecklist(painel, {
      montarChecklist: new MontarChecklistDaFicha(acesso, montador, d.relogio),
      acrescentarItem: new AcrescentarItemAoChecklist(acesso, d.requisitos, d.ids, d.relogio),
      alterarItem: new AlterarItemDoChecklist(acesso, d.relogio),
      dispensarItem: new DispensarItemDoChecklist(acesso, d.relogio),
      reativarItem: new ReativarItemDoChecklist(acesso, d.relogio),
    });
    rotasDeAcoes(painel, {
      criarAcao: new CriarAcaoDeRegularizacao(acesso, d.usuarios, d.ids, d.relogio),
      alterarAcao: new AlterarAcaoDeRegularizacao(acesso, d.usuarios, d.relogio),
      mudarEstadoDaAcao: new MudarEstadoDaAcao(acesso, d.relogio),
      andamentoDasAcoes: new ConsultarAndamentoDasAcoes(acesso),
    });
    rotasDeImpedimentos(painel, {
      registrarImpedimento: new RegistrarImpedimento(acesso, d.usuarios, d.ids, d.relogio),
      alterarImpedimento: new AlterarImpedimento(acesso, d.usuarios, d.relogio),
      mudarEstadoDoImpedimento: new MudarEstadoDoImpedimento(acesso, d.relogio),
      resumoDeImpedimentos: new ConsultarResumoDeImpedimentos(acesso),
    });
    rotasDeAvaliacoesAmbientais(painel, {
      registrarAvaliacaoAmbiental: new RegistrarAvaliacaoAmbiental(acesso, d.ids, d.relogio),
      registrarVerificacaoAmbiental: new RegistrarVerificacaoAmbiental(acesso, d.relogio),
      listarAvaliacoesAmbientais: new ListarAvaliacoesAmbientais(acesso),
      resumoDasAvaliacoesAmbientais: new ConsultarResumoDasAvaliacoesAmbientais(acesso),
    });
    rotasDoCatalogo(painel, {
      preverAplicabilidade: new PreverAplicabilidade(new ListarFichas(d.repositorio)),
      cadastrarRequisito: new CadastrarRequisito(d.requisitos, d.ids, d.relogio),
      revisarRequisito: new RevisarRequisito(d.requisitos, d.relogio),
      situacaoDoRequisito: new AlterarSituacaoDoRequisito(d.requisitos, d.relogio),
      listarRequisitos: new ListarRequisitos(d.requisitos),
      consultarRequisito: new ConsultarRequisito(d.requisitos),
      cadastrarModelo: new CadastrarModelo(d.requisitos, d.ids, d.relogio),
      revisarModelo: new RevisarModelo(d.requisitos, d.relogio),
      situacaoDoModelo: new AlterarSituacaoDoModelo(d.requisitos, d.relogio),
      listarModelos: new ListarModelos(d.requisitos),
      consultarModelo: new ConsultarModelo(d.requisitos),
    });
    rotasDasOrientacoes(painel, {
      criarOrientacao: new CriarOrientacao(d.requisitos, d.ids, d.relogio),
      redigirOrientacao: new RedigirOrientacao(d.requisitos, d.relogio),
      publicarOrientacao: new PublicarOrientacao(d.requisitos, d.relogio),
      retirarOrientacao: new RetirarOrientacao(d.requisitos, d.relogio),
      listarOrientacoes: new ListarOrientacoes(d.requisitos),
      consultarOrientacao: new ConsultarOrientacao(d.requisitos),
      consultarVersao: new ConsultarVersaoDaOrientacao(d.requisitos),
      orientarPendencia: new OrientarPendenciaDaFicha(
        acesso,
        new OrientadorDePendencias(d.requisitos),
      ),
    });
    rotasDasUnidades(painel, {
      cadastrarUnidade: new CadastrarUnidade(d.unidades, d.requisitos, d.ids, d.relogio),
      atualizarUnidade: new AtualizarUnidade(d.unidades, d.requisitos, d.relogio),
      publicarUnidade: new PublicarUnidade(d.unidades, d.relogio),
      retirarUnidade: new RetirarUnidade(d.unidades, d.relogio),
      listarUnidades: new ListarUnidades(d.unidades),
      consultarUnidade: new ConsultarUnidade(d.unidades),
      buscarUnidadesExternas: new BuscarUnidadesExternas(
        d.buscaDeUnidades,
        d.unidades,
        d.requisitos,
        d.ids,
        d.relogio,
      ),
      indicarUnidades: new IndicarUnidadesParaPendencia(
        acesso,
        new IndicadorDeUnidades(d.unidades, d.referenciaDeMunicipios),
      ),
    });
  });

  // Debug: segundo listener (porta própria, só 127.0.0.1), com as MESMAS dependências e o mesmo processo.
  // A API principal não tem nenhuma rota /debug: o proxy do painel não alcança o debug.
  let appDebug: ReturnType<typeof Fastify> | undefined;
  if (ferramentasDeDebug) {
    appDebug = Fastify({ logger: d.log });
    appDebug.setErrorHandler(tratarErro);
    aceitarCorpoJsonVazio(appDebug);
    const ouvinteDeDebug = appDebug;
    app.addHook('onClose', async () => {
      await ouvinteDeDebug.close();
    });
    rotasDeDebug(appDebug, {
      ...ferramentasDeDebug.estado,
      atender,
      atualizarDocumento,
      repositorio: d.repositorio,
      painelUrl: d.debug.painelUrl,
      relogio: d.relogio,
      porta: d.debug.porta ?? PORTA_PADRAO_DO_DEBUG,
      ...(d.debug.token ? { token: d.debug.token } : {}),
    });
  }

  return {
    app,
    /** Listener de debug (127.0.0.1, `DEBUG_PORTA`); só existe com o debug ligado. */
    appDebug,
    dependencias: d,
    debug: ferramentasDeDebug?.estado,
    webhookOcioso: webhook.ocioso,
    /**
     * Uma varredura das caixas (#47): recupera o que um reinício deixou preso e tenta de novo o que
     * falhou e já venceu a espera. O servidor a chama de tempos em tempos; os testes, com relógio fixo.
     */
    varrerCaixas: async () => {
      const atendidas = await entradas.processarPendentes();
      for (const r of atendidas) registrarResultado(app.log, r);
      const enviadas = await respostas.tentarPendentes();
      return { atendidas: atendidas.length, ...enviadas };
    },
  };
}

function prepararDebug(d: Dependencias) {
  const simulacoes = new Simulacoes();
  const conversas = new Conversas();
  const agora = () => d.relogio.agora();
  const rastreador = new Rastreador(agora);
  const transcritor = new TranscritorDeDesenvolvimento(simulacoes);
  const diagnostico = new Diagnostico(
    [
      d.diagnosticoDaPersistencia,
      {
        porta: 'mensageiro (WhatsApp)',
        adaptador: 'desenvolvimento: guarda as respostas, não envia',
        tipo: 'simulado',
        observacao: 'Com o debug ligado nada é enviado, mesmo com WHATSAPP_MODO=evolution',
      },
      {
        porta: 'transcritor de áudio',
        adaptador: 'desenvolvimento: devolve o texto informado no debug',
        tipo: 'simulado',
        observacao: 'O adaptador real (faster-whisper) não é usado com o debug ligado',
      },
      {
        porta: 'extrator de dados do relato',
        adaptador: extracaoComClaudeLigada()
          ? 'Claude (modelo de linguagem), com regras como reserva'
          : 'regras em português (determinístico)',
        tipo: 'real',
        observacao: extracaoComClaudeLigada()
          ? 'Só para ficha fictícia: a fala (com números longos omitidos, mas com nomes) vai ao provedor; ficha real usa só regras, até a #9 (ADR 0008)'
          : 'Claude desligado (precisa de ANTHROPIC_API_KEY e EXTRACAO_COM_CLAUDE=sim): só regras, sem rede (ADR 0008)',
      },
      {
        porta: 'consulta de embargos (Ibama)',
        adaptador: 'base aberta em arquivo, indexada em memória',
        tipo: 'real',
        observacao:
          'Precisa de "pnpm --filter @produdoc/api embargos:atualizar" e de base recente (EMBARGOS_IDADE_MAXIMA_DIAS); docs/integracoes/embargos-ibama.md',
        verificar: async () => {
          const { dataDaBase } = await d.consultaDeEmbargos.consultarPorCpf('00000000000');
          return `base de ${dataDaBase} carregada`;
        },
      },
      {
        porta: 'consentimento para consulta automática',
        adaptador: 'nenhum consentimento registrado',
        tipo: 'nao-configurado',
        observacao:
          'Registro de consentimento (#9) ainda não implementado: a checagem de embargo fica desligada (EMBARGOS_CHECAGEM) e, ligada, só aceita ficha fictícia',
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
    ],
    agora,
  );
  return {
    estado: { simulacoes, conversas, rastreador, diagnostico, audios: transcritor },
    portas: {
      repositorio: rastreador.rastrear('fichas', d.repositorio),
      usuarios: rastreador.rastrear('usuarios', d.usuarios),
      trilha: rastreador.rastrear('trilha', d.trilha),
      mensageiro: rastreador.rastrear(
        'mensageiro',
        new MensageiroDeDesenvolvimento(simulacoes, conversas, agora, () =>
          rastreador.correlacaoAtual(),
        ),
      ),
      transcritor: rastreador.rastrear('transcritor', transcritor),
      extrator: rastreador.rastrear('extrator', d.extrator),
      extratorExterno: d.extratorExterno
        ? rastreador.rastrear('extrator-externo', d.extratorExterno)
        : undefined,
    },
  };
}

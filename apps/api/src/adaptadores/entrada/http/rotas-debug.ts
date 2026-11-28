import { randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  AtenderMensagemWhatsApp,
  Ator,
  AtualizarDocumento,
  Relogio,
  RepositorioDeFichas,
} from '@produdoc/aplicacao';
import {
  CenarioSchema,
  MensagemSimuladaEntradaSchema,
  SimulacoesEntradaSchema,
  type CenarioDto,
  type ConversaDto,
  type EstadoDoDebugDto,
  type ExecucaoDto,
  type FamiliaDoDebugDto,
  type MensagemSimuladaEntradaDto,
  type ResultadoDoDebugDto,
} from '@produdoc/contratos';
import { Telefone } from '@produdoc/dominio';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  FAIXA_SIMULADA,
  ehFichaFicticia,
  ehTelefoneFicticio,
  telefoneSimulado,
} from '../../../dados-ficticios';
import type { Diagnostico } from '../../../desenvolvimento/diagnostico';
import type {
  Conversas,
  RegistroDeAudioSimulado,
  Simulacoes,
} from '../../../desenvolvimento/estado';
import type { Execucao, Rastreador } from '../../../desenvolvimento/rastreamento';
import { paraDetalhe } from './mapeadores';
import { processarWebhook } from './rotas-whatsapp';

export interface DependenciasDoDebug {
  atender: AtenderMensagemWhatsApp;
  atualizarDocumento: AtualizarDocumento;
  repositorio: RepositorioDeFichas;
  rastreador: Rastreador;
  diagnostico: Diagnostico;
  simulacoes: Simulacoes;
  conversas: Conversas;
  audios: RegistroDeAudioSimulado;
  painelUrl: string;
  relogio: Relogio;
  /** Porta da API: o `Host` das requisições locais tem de bater com ela (ou vir sem porta). */
  porta: number;
  /** Origens que podem mudar estado sem o cabeçalho `x-produdoc-debug` (padrão: o app de debug em :5174). */
  origensPermitidas?: string[];
  /** Com token, o acesso vale de qualquer máquina com `x-debug-token`; sem ele, só local. */
  token?: string;
}

const LOCAIS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const ORIGENS_DO_APP_DE_DEBUG = ['http://127.0.0.1:5174', 'http://localhost:5174'];
/** Cabeçalho que o app de debug envia nas chamadas; navegador de outro site não consegue enviá-lo sem CORS. */
const CABECALHO_DO_APP = 'x-produdoc-debug';
/** Sinais de que a requisição passou por um proxy: sem token, não vale como "máquina local". */
const CABECALHOS_DE_PROXY = ['x-forwarded-for', 'x-forwarded-host', 'forwarded'];
/** Ficha fictícia usada pelos cenários de "produtor conhecido" (ver dados-ficticios.ts). */
const TELEFONE_DE_DEMONSTRACAO = '5565999990001';
/** Quem aparece na trilha quando o debug simula uma ação do painel. */
const DESENVOLVEDOR = 'debug-desenvolvedor';

const negar = (resposta: FastifyReply) =>
  resposta.status(403).send({
    codigo: 'DEBUG_RESTRITO',
    mensagem: 'Painel de debug só pela máquina local (sem proxy) ou com x-debug-token',
  });

const recusarNaoFicticio = (resposta: FastifyReply) =>
  resposta.status(403).send({
    codigo: 'DEBUG_SO_FICTICIO',
    mensagem: 'O debug só lida com famílias fictícias (demo-* e telefones 5565999990900..999)',
  });

/** `Host` de loopback, sem porta ou com a porta da API (contra DNS rebinding). */
function hostLocal(host: string | undefined, porta: number): boolean {
  const m = /^(localhost|127\.0\.0\.1|\[::1\])(?::(\d+))?$/i.exec((host ?? '').trim());
  return !!m && (m[2] === undefined || Number(m[2]) === porta);
}

function liberado(req: FastifyRequest, d: DependenciasDoDebug): boolean {
  if (d.token) {
    const recebido = Buffer.from(String(req.headers['x-debug-token'] ?? ''));
    const esperado = Buffer.from(d.token);
    return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
  }
  if (!LOCAIS.has(req.ip)) return false;
  if (!hostLocal(req.headers.host, d.porta)) return false;
  if (CABECALHOS_DE_PROXY.some((c) => req.headers[c] !== undefined)) return false;
  // Contra CSRF: quem muda estado precisa do cabeçalho próprio ou de uma origem permitida.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origem = req.headers.origin;
    const origemOk =
      origem !== undefined && (d.origensPermitidas ?? ORIGENS_DO_APP_DE_DEBUG).includes(origem);
    if (req.headers[CABECALHO_DO_APP] !== '1' && !origemOk) return false;
  }
  return true;
}

const normalizar = (telefone: string) => {
  try {
    return Telefone.criar(telefone).valor;
  } catch {
    return telefone.replace(/\D/g, '');
  }
};

const paraExecucao = (e: Execucao): ExecucaoDto => ({ ...e, inicio: e.inicio.toISOString() });

/**
 * Painel de debug (#32): SÓ registrado em desenvolvimento (ver `configDoDebug`).
 * Simula o agricultor pelo MESMO processamento do webhook e ações do painel pelos MESMOS casos de uso.
 */
export function rotasDeDebug(app: FastifyInstance, d: DependenciasDoDebug) {
  void app.register(async (escopo) => {
    escopo.addHook('onRequest', async (req, resposta) => {
      if (!liberado(req, d)) return negar(resposta);
    });

    const conversa = async (telefone: string): Promise<ConversaDto> => {
      const numero = normalizar(telefone);
      const ficha = await d.repositorio.buscarPorTelefone(numero);
      return {
        telefone: numero,
        mensagens: d.conversas.doTelefone(numero).map((m) => ({
          direcao: m.direcao,
          texto: m.texto,
          em: m.em.toISOString(),
          ...(m.correlacao ? { correlacao: m.correlacao } : {}),
        })),
        ficha: ficha && ehFichaFicticia(ficha) ? paraDetalhe(ficha) : null,
      };
    };

    const estado = (): EstadoDoDebugDto => ({
      adaptadores: d.diagnostico.estado().map(({ ultimaVerificacao, ...a }) => ({
        ...a,
        ...(ultimaVerificacao
          ? { ultimaVerificacao: { ...ultimaVerificacao, em: ultimaVerificacao.em.toISOString() } }
          : {}),
      })),
      simulacoes: {
        falhaNoEnvio: d.simulacoes.falhaNoEnvio,
        transcricaoIndisponivel: d.simulacoes.transcricaoIndisponivel,
      },
      painelUrl: d.painelUrl,
    });

    /** Simula uma mensagem do agricultor montando o payload da Meta e passando pelo processamento do webhook. */
    const simularMensagem = async (bruta: MensagemSimuladaEntradaDto) => {
      const entrada = MensagemSimuladaEntradaSchema.parse(bruta);
      const telefone = normalizar(entrada.telefone);
      const mensagem =
        entrada.tipo === 'audio'
          ? { type: 'audio', audio: { id: d.audios.registrarAudio(entrada.texto) } }
          : { type: 'text', text: { body: entrada.texto } };
      const payload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [
                    {
                      wa_id: telefone,
                      ...(entrada.nomePerfil ? { profile: { name: entrada.nomePerfil } } : {}),
                    },
                  ],
                  messages: [
                    {
                      from: telefone,
                      // Id único mesmo após reiniciar a API: o atendimento ignora id repetido.
                      id: `debug-${randomUUID()}`,
                      timestamp: String(Math.floor(d.relogio.agora().getTime() / 1000)),
                      ...mensagem,
                    },
                  ],
                },
              },
            ],
          },
        ],
      };
      const { execucao } = await d.rastreador.executar(
        `mensagem de ${entrada.tipo} simulada`,
        async () => {
          const correlacao = d.rastreador.correlacaoAtual();
          d.conversas.registrar({
            telefone,
            direcao: 'recebida',
            texto: entrada.tipo === 'audio' ? `🎤 ${entrada.texto}` : entrada.texto,
            em: d.relogio.agora(),
            ...(correlacao ? { correlacao } : {}),
          });
          return processarWebhook(payload, d.atender);
        },
        (r) => {
          if (!r.valido) return { ok: false, erro: 'Payload fora do contrato do webhook' };
          const primeiro = r.resultados[0];
          if (!primeiro) return { ok: false, erro: 'Nenhuma mensagem extraída do payload' };
          // Mensagem salva, mas a resposta do bot não saiu: para quem depura, é uma falha do envio.
          if (primeiro.ok && primeiro.resultado.acao === 'recebida-sem-resposta') {
            return { ok: false, erro: primeiro.resultado.motivo };
          }
          return primeiro.ok
            ? {
                acao: primeiro.resultado.acao,
                ...('fichaId' in primeiro.resultado ? { fichaId: primeiro.resultado.fichaId } : {}),
              }
            : { ok: false, erro: primeiro.erro.message };
        },
      );
      return { execucao, telefone };
    };

    /** Simula a ação do intermediário de conferir o próximo documento, pelo mesmo caso de uso do painel. */
    const conferirProximoDocumento = async (telefone: string) => {
      const ficha = await d.repositorio.buscarPorTelefone(telefone);
      const passo = ficha?.proximoPasso();
      const { execucao } = await d.rastreador.executar(
        'intermediário confere o próximo documento',
        async () => {
          if (ficha && !ehFichaFicticia(ficha)) throw new Error('A ficha não é fictícia');
          if (!ficha?.instituicaoId)
            throw new Error('Ficha fictícia sem instituição; reinicie a API');
          if (!passo)
            throw new Error(
              'A ficha não tem próximo documento; reinicie a API para restaurar os dados fictícios',
            );
          const ator: Ator = {
            usuarioId: DESENVOLVEDOR,
            instituicaoId: ficha.instituicaoId,
            papel: 'intermediario',
          };
          return d.atualizarDocumento.executar({
            ator,
            fichaId: ficha.id,
            tipo: passo.tipo,
            situacao: 'conferido',
          });
        },
        (f) => ({ fichaId: f.id, acao: `documento ${passo?.tipo ?? ''} conferido` }),
      );
      return execucao;
    };

    const proximoTelefoneLivre = async () => {
      for (let n = FAIXA_SIMULADA.de; n <= FAIXA_SIMULADA.ate; n += 1) {
        const telefone = telefoneSimulado(n);
        if (
          !(await d.repositorio.buscarPorTelefone(telefone)) &&
          !d.conversas.doTelefone(telefone).length
        )
          return telefone;
      }
      throw new Error('Sem telefones fictícios livres; reinicie a API');
    };

    const CENARIOS: Record<CenarioDto, () => Promise<{ telefone: string; execucoes: Execucao[] }>> =
      {
        'primeiro-contato': async () => {
          const r = await simularMensagem({
            telefone: await proximoTelefoneLivre(),
            nomePerfil: 'Produtor Simulado',
            texto: 'oi, quero pedir crédito',
          });
          return { telefone: r.telefone, execucoes: [r.execucao] };
        },
        'produtor-conhecido': async () => {
          const r = await simularMensagem({
            telefone: TELEFONE_DE_DEMONSTRACAO,
            texto: 'bom dia, o que falta?',
          });
          return { telefone: r.telefone, execucoes: [r.execucao] };
        },
        'pedido-de-ajuda': async () => {
          const r = await simularMensagem({
            telefone: TELEFONE_DE_DEMONSTRACAO,
            texto: 'não entendi, preciso de ajuda',
          });
          return { telefone: r.telefone, execucoes: [r.execucao] };
        },
        'mudanca-do-proximo-documento': async () => {
          const execucao = await conferirProximoDocumento(TELEFONE_DE_DEMONSTRACAO);
          return { telefone: TELEFONE_DE_DEMONSTRACAO, execucoes: [execucao] };
        },
      };

    escopo.get('/debug/estado', async () => estado());

    escopo.post('/debug/adaptadores/verificacao', async () => {
      await d.diagnostico.verificarTodos();
      return estado();
    });

    escopo.put('/debug/simulacoes', async (req) => {
      const s = SimulacoesEntradaSchema.parse(req.body ?? {});
      if (s.falhaNoEnvio !== undefined) d.simulacoes.falhaNoEnvio = s.falhaNoEnvio;
      if (s.transcricaoIndisponivel !== undefined)
        d.simulacoes.transcricaoIndisponivel = s.transcricaoIndisponivel;
      return estado();
    });

    escopo.get('/debug/familias', async () => {
      const fichas = (await d.repositorio.listar()).filter(ehFichaFicticia);
      const itens: FamiliaDoDebugDto[] = fichas.map((f) => ({
        fichaId: f.id,
        nomeResponsavel: f.nomeResponsavel,
        telefone: f.telefone.valor,
        municipio: f.municipio,
        etapa: f.etapa,
      }));
      return { itens };
    });

    escopo.post('/debug/mensagens', async (req, resposta) => {
      const entrada = MensagemSimuladaEntradaSchema.parse(req.body ?? {});
      if (!ehTelefoneFicticio(entrada.telefone)) return recusarNaoFicticio(resposta);
      const { execucao, telefone } = await simularMensagem(req.body as MensagemSimuladaEntradaDto);
      return {
        execucoes: [paraExecucao(execucao)],
        conversa: await conversa(telefone),
      } satisfies ResultadoDoDebugDto;
    });

    escopo.get('/debug/conversas/:telefone', async (req, resposta) => {
      const { telefone } = z.object({ telefone: z.string() }).parse(req.params);
      if (!ehTelefoneFicticio(telefone)) return recusarNaoFicticio(resposta);
      return conversa(telefone);
    });

    escopo.get('/debug/execucoes', async () => ({
      itens: d.rastreador.execucoes().map(paraExecucao),
    }));

    escopo.post('/debug/cenarios/:cenario', async (req) => {
      const { cenario } = z.object({ cenario: CenarioSchema }).parse(req.params);
      const { telefone, execucoes } = await CENARIOS[cenario]();
      return {
        execucoes: execucoes.map(paraExecucao),
        conversa: await conversa(telefone),
      } satisfies ResultadoDoDebugDto;
    });
  });
}

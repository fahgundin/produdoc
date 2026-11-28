import { randomUUID, timingSafeEqual } from 'node:crypto';
import type {
  AtenderMensagemWhatsApp,
  Ator,
  AtualizarDocumento,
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
  /** Com token, o acesso vale de qualquer máquina com `x-debug-token`; sem ele, só local. */
  token?: string;
}

const LOCAIS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** Ficha fictícia usada pelos cenários de "produtor conhecido" (ver dados-ficticios.ts). */
const TELEFONE_DE_DEMONSTRACAO = '5565999990001';
/** Quem aparece na trilha quando o debug simula uma ação do painel. */
const DESENVOLVEDOR = 'debug-desenvolvedor';

const negar = (resposta: FastifyReply) =>
  resposta.status(403).send({
    codigo: 'DEBUG_RESTRITO',
    mensagem: 'Painel de debug só pela máquina local ou com x-debug-token',
  });

function liberado(req: FastifyRequest, token: string | undefined): boolean {
  if (!token) return LOCAIS.has(req.ip);
  const recebido = Buffer.from(String(req.headers['x-debug-token'] ?? ''));
  const esperado = Buffer.from(token);
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado);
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
      if (!liberado(req, d.token)) return negar(resposta);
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
        ficha: ficha ? paraDetalhe(ficha) : null,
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
      const antes = d.conversas.tamanho;
      d.conversas.registrar({
        telefone,
        direcao: 'recebida',
        texto: entrada.tipo === 'audio' ? `🎤 ${entrada.texto}` : entrada.texto,
        em: new Date(),
      });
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
                      id: `debug-${randomUUID()}`,
                      timestamp: String(Date.now()),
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
        () => processarWebhook(payload, d.atender),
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
      d.conversas.correlacionar(antes, execucao.correlacao);
      return { execucao, telefone };
    };

    /** Simula a ação do intermediário de conferir o próximo documento, pelo mesmo caso de uso do painel. */
    const conferirProximoDocumento = async (telefone: string) => {
      const ficha = await d.repositorio.buscarPorTelefone(telefone);
      const passo = ficha?.proximoPasso();
      const antes = d.conversas.tamanho;
      const { execucao } = await d.rastreador.executar(
        'intermediário confere o próximo documento',
        async () => {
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
      d.conversas.correlacionar(antes, execucao.correlacao);
      return execucao;
    };

    const proximoTelefoneLivre = async () => {
      // Faixa reservada para produtores simulados: 55 65 99999-0900 a 99999-0999.
      for (let n = 900; n < 1000; n += 1) {
        const telefone = `556599999${String(n).padStart(4, '0')}`;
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
      const fichas = await d.repositorio.listar();
      const itens: FamiliaDoDebugDto[] = fichas.map((f) => ({
        fichaId: f.id,
        nomeResponsavel: f.nomeResponsavel,
        telefone: f.telefone.valor,
        municipio: f.municipio,
        etapa: f.etapa,
      }));
      return { itens };
    });

    escopo.post('/debug/mensagens', async (req) => {
      const { execucao, telefone } = await simularMensagem(req.body as MensagemSimuladaEntradaDto);
      return {
        execucoes: [paraExecucao(execucao)],
        conversa: await conversa(telefone),
      } satisfies ResultadoDoDebugDto;
    });

    escopo.get('/debug/conversas/:telefone', async (req) => {
      const { telefone } = z.object({ telefone: z.string() }).parse(req.params);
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

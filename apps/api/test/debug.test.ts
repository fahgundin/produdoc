import {
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  ConversaSchema,
  EstadoDoDebugSchema,
  ExecucaoSchema,
  FamiliaDoDebugSchema,
  FichaDetalheSchema,
  ResultadoDoDebugSchema,
  SessaoSchema,
} from '@produdoc/contratos';
import type { InjectOptions } from 'fastify';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { configDoDebug, montarApp, type ConfigDoDebug } from '../src/composicao';
import {
  carregarDadosFicticios,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';

const LIGADO: ConfigDoDebug = { habilitado: true, painelUrl: 'http://localhost:5173' };

const montar = async (debug: ConfigDoDebug = LIGADO) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  await carregarDadosFicticios(repositorio, new Date('2026-11-28T12:00:00Z'));
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app } = montarApp({
    repositorio,
    usuarios,
    cifrador,
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(),
    log: false,
    debug,
  });
  const pedir = async <T extends z.ZodType>(schema: T, opcoes: InjectOptions) => {
    const r = await app.inject(opcoes);
    expect(r.statusCode, r.body).toBe(200);
    return schema.parse(r.json());
  };
  return { app, pedir };
};

describe('configDoDebug', () => {
  it('desligado por padrão', () => {
    expect(configDoDebug({}).habilitado).toBe(false);
  });

  it('liga só com DEBUG_PAINEL=sim, fora de produção e com dados fictícios', () => {
    expect(configDoDebug({ DEBUG_PAINEL: 'sim' })).toMatchObject({ habilitado: true });
    expect(configDoDebug({ DEBUG_PAINEL: 'sim', NODE_ENV: 'production' })).toMatchObject({
      habilitado: false,
      motivo: 'NODE_ENV=production',
    });
    expect(configDoDebug({ DEBUG_PAINEL: 'sim', DADOS_FICTICIOS: 'nao' }).habilitado).toBe(false);
    expect(configDoDebug({ DEBUG_PAINEL: 'sim', DEBUG_TOKEN: 't' }).token).toBe('t');
  });
});

describe('acesso ao debug', () => {
  it('desligado, as rotas nem existem (404)', async () => {
    const { app } = await montar({ habilitado: false, painelUrl: '' });
    expect((await app.inject({ url: '/debug/estado' })).statusCode).toBe(404);
  });

  it('sem token: só pela máquina local; login de intermediário não libera', async () => {
    const { app } = await montar();
    expect((await app.inject({ url: '/debug/estado' })).statusCode).toBe(200);
    const sessao = await app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'gestora@cooperativa-exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
    });
    const { token } = SessaoSchema.parse(sessao.json());
    const remoto = await app.inject({
      url: '/debug/estado',
      remoteAddress: '10.0.0.7',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(remoto.statusCode).toBe(403);
    expect(remoto.json()).toMatchObject({ codigo: 'DEBUG_RESTRITO' });
  });

  it('com DEBUG_TOKEN: exige o token, inclusive na máquina local', async () => {
    const { app } = await montar({ ...LIGADO, token: 'token-do-time' });
    expect((await app.inject({ url: '/debug/estado' })).statusCode).toBe(403);
    expect(
      (await app.inject({ url: '/debug/estado', headers: { 'x-debug-token': 'errado-errado' } }))
        .statusCode,
    ).toBe(403);
    const ok = await app.inject({
      url: '/debug/estado',
      remoteAddress: '10.0.0.7',
      headers: { 'x-debug-token': 'token-do-time' },
    });
    expect(ok.statusCode).toBe(200);
  });
});

describe('estado e adaptadores', () => {
  it('mostra o tipo de cada adaptador; verificação só aparece depois de verificar', async () => {
    const { pedir } = await montar();
    const antes = await pedir(EstadoDoDebugSchema, { url: '/debug/estado' });
    const porPorta = Object.fromEntries(antes.adaptadores.map((a) => [a.porta.split(' ')[0], a]));
    expect(porPorta.mensageiro?.estado).toBe('simulado');
    expect(porPorta['persistência']?.estado).toBe('simulado');
    expect(porPorta['sessões']?.estado).toBe('real');
    expect(antes.adaptadores.every((a) => a.ultimaVerificacao === undefined)).toBe(true);

    const depois = await pedir(EstadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/adaptadores/verificacao',
    });
    const sessoes = depois.adaptadores.find((a) => a.porta.startsWith('sessões'));
    expect(sessoes?.ultimaVerificacao).toMatchObject({
      ok: true,
      detalhe: 'emite e valida tokens',
    });
    expect(
      depois.adaptadores.find((a) => a.porta.startsWith('mensageiro'))?.ultimaVerificacao,
    ).toBeUndefined();
  });

  it('lista as famílias fictícias', async () => {
    const { pedir } = await montar();
    const { itens } = await pedir(z.object({ itens: z.array(FamiliaDoDebugSchema) }), {
      url: '/debug/familias',
    });
    expect(itens.map((f) => f.fichaId).sort()).toEqual(['demo-1', 'demo-2', 'demo-3']);
  });
});

describe('conversa simulada', () => {
  it('primeiro contato cria a ficha, captura a resposta e rastreia as etapas sem dados pessoais', async () => {
    const { pedir } = await montar();
    const r = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/primeiro-contato',
    });
    const [execucao] = r.execucoes;
    expect(execucao).toMatchObject({ ok: true, acao: 'ficha-criada' });
    expect(execucao?.etapas.map((e) => e.nome)).toEqual(
      expect.arrayContaining([
        'fichas.buscarPorTelefone',
        'fichas.salvar',
        'mensageiro.enviarTexto',
      ]),
    );
    expect(r.conversa.telefone).toBe('5565999990900');
    expect(r.conversa.mensagens.map((m) => m.direcao)).toEqual(['recebida', 'enviada']);
    expect(r.conversa.mensagens.every((m) => m.correlacao === execucao?.correlacao)).toBe(true);
    expect(r.conversa.ficha?.origem).toBe('whatsapp');
    expect(JSON.stringify(r.execucoes)).not.toMatch(/\d{8,}/);

    const segundo = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/primeiro-contato',
    });
    expect(segundo.conversa.telefone).toBe('5565999990901');
  });

  it('fluxo completo: mensagem → ficha → painel → alteração documental → resposta ao produtor', async () => {
    const { app, pedir } = await montar();
    const conhecido = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/produtor-conhecido',
    });
    expect(conhecido.execucoes[0]).toMatchObject({
      ok: true,
      acao: 'proximo-passo-enviado',
      fichaId: 'demo-1',
    });
    expect(conhecido.conversa.ficha?.proximoPasso?.tipo).toBe('car');

    const sessao = await app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'tecnica@cooperativa-exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
    });
    const painel = await app.inject({
      url: '/fichas/demo-1',
      headers: { authorization: `Bearer ${SessaoSchema.parse(sessao.json()).token}` },
    });
    expect(FichaDetalheSchema.parse(painel.json()).id).toBe('demo-1');

    const mudanca = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/mudanca-do-proximo-documento',
    });
    expect(mudanca.execucoes[0]).toMatchObject({ ok: true, acao: 'documento car conferido' });
    expect(mudanca.conversa.ficha?.proximoPasso?.tipo).toBe('consulta-embargo');
    expect(mudanca.conversa.mensagens.at(-1)).toMatchObject({ direcao: 'enviada' });
    expect(mudanca.conversa.mensagens.at(-1)?.texto).toContain('consulta de embargo');
  });

  it('pedido de ajuda é encaminhado para uma pessoa', async () => {
    const { pedir } = await montar();
    const r = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/pedido-de-ajuda',
    });
    expect(r.execucoes[0]?.acao).toBe('encaminhado-para-humano');
  });

  it('mensagem livre de produtor novo e consulta da conversa', async () => {
    const { pedir } = await montar();
    await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/mensagens',
      payload: { telefone: '(65) 99999-0950', nomePerfil: 'Dona Simulada', texto: 'oi' },
    });
    const conversa = await pedir(ConversaSchema, { url: '/debug/conversas/5565999990950' });
    expect(conversa.ficha?.nomeResponsavel).toBe('Dona Simulada');
    const execucoes = await pedir(z.object({ itens: z.array(ExecucaoSchema) }), {
      url: '/debug/execucoes',
    });
    expect(execucoes.itens).toHaveLength(1);
  });
});

describe('falhas simuladas', () => {
  it('falha no envio aparece na execução e o serviço continua depois', async () => {
    const { app, pedir } = await montar();
    await pedir(EstadoDoDebugSchema, {
      method: 'PUT',
      url: '/debug/simulacoes',
      payload: { falhaNoEnvio: true },
    });
    const falhou = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/produtor-conhecido',
    });
    expect(falhou.execucoes[0]).toMatchObject({
      ok: false,
      erro: 'Falha simulada no envio da mensagem',
    });
    expect(
      falhou.execucoes[0]?.etapas.find((e) => e.nome === 'mensageiro.enviarTexto'),
    ).toMatchObject({ ok: false });

    // O webhook real continua respondendo 200 mesmo com a falha (a Meta não reenvia o lote).
    const webhook = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  messages: [
                    {
                      from: '5565999990001',
                      id: 'w',
                      timestamp: '1',
                      type: 'text',
                      text: { body: 'oi' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    });
    expect(webhook.statusCode).toBe(200);

    await pedir(EstadoDoDebugSchema, {
      method: 'PUT',
      url: '/debug/simulacoes',
      payload: { falhaNoEnvio: false },
    });
    const voltou = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/produtor-conhecido',
    });
    expect(voltou.execucoes[0]?.ok).toBe(true);
  });

  it('transcrição indisponível: pede outro áudio, e o texto continua funcionando', async () => {
    const { pedir } = await montar();
    await pedir(EstadoDoDebugSchema, {
      method: 'PUT',
      url: '/debug/simulacoes',
      payload: { transcricaoIndisponivel: true },
    });
    const audio = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/mensagens',
      payload: { telefone: '5565999990001', tipo: 'audio', texto: 'quero saber do CAR' },
    });
    expect(audio.execucoes[0]).toMatchObject({
      ok: false, // a etapa da transcrição falhou, mas o agricultor foi respondido
      acao: 'audio-nao-entendido',
    });
    const texto = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/mensagens',
      payload: { telefone: '5565999990001', texto: 'oi' },
    });
    expect(texto.execucoes[0]?.ok).toBe(true);
  });

  it('áudio simulado usa o texto falado como transcrição', async () => {
    const { pedir } = await montar();
    const r = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/mensagens',
      payload: { telefone: '5565999990001', tipo: 'audio', texto: 'não entendi nada' },
    });
    expect(r.execucoes[0]?.acao).toBe('encaminhado-para-humano');
    expect(r.execucoes[0]?.etapas.map((e) => e.nome)).toContain('transcritor.transcrever');
  });
});

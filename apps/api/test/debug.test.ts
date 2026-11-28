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
import { FichaFamilia } from '@produdoc/dominio';
import {
  carregarDadosFicticios,
  ehTelefoneFicticio,
  carregarLoginsDeDemonstracao,
  SENHA_DE_DEMONSTRACAO,
} from '../src/dados-ficticios';

const LIGADO: ConfigDoDebug = { habilitado: true, painelUrl: 'http://localhost:5173', porta: 3333 };
const AGORA = new Date('2026-11-28T12:00:00Z');
/** Ficha de verdade (fora de demo-* e da faixa simulada): o debug não pode listá-la nem alterá-la. */
const TELEFONE_NAO_FICTICIO = '5511988887777';

/** Requisição como o app de debug faz: pela máquina local, com o Host da API e o cabeçalho próprio. */
const local = (opcoes: InjectOptions): InjectOptions => ({
  ...opcoes,
  headers: { host: '127.0.0.1:3333', 'x-produdoc-debug': '1', ...opcoes.headers },
});

const montar = async (debug: ConfigDoDebug = LIGADO) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  await carregarDadosFicticios(repositorio, AGORA);
  await repositorio.salvar(
    FichaFamilia.criar({
      id: 'real-1',
      nomeResponsavel: 'Produtor Nao Ficticio',
      telefone: TELEFONE_NAO_FICTICIO,
      municipio: 'Cuiabá',
      uf: 'MT',
      origem: 'whatsapp',
      agora: AGORA,
    }),
  );
  await carregarLoginsDeDemonstracao(usuarios, cifrador);
  const { app, debug: estadoDoDebug } = montarApp({
    repositorio,
    usuarios,
    cifrador,
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(AGORA),
    log: false,
    debug,
  });
  const pedir = async <T extends z.ZodType>(schema: T, opcoes: InjectOptions) => {
    const r = await app.inject(local(opcoes));
    expect(r.statusCode, r.body).toBe(200);
    return schema.parse(r.json());
  };
  return { app, pedir, estadoDoDebug };
};

const webhookDe = (telefone: string, ...textos: string[]) => ({
  object: 'whatsapp_business_account',
  entry: [
    {
      changes: [
        {
          value: {
            messages: (textos.length ? textos : ['oi']).map((body, i) => ({
              from: telefone,
              id: `w${i}`,
              timestamp: '1',
              type: 'text',
              text: { body },
            })),
          },
        },
      ],
    },
  ],
});

describe('configDoDebug', () => {
  const base = { DEBUG_PAINEL: 'sim', NODE_ENV: 'development' };

  it('desligado por padrão', () => {
    expect(configDoDebug({}).habilitado).toBe(false);
  });

  it('liga só com DEBUG_PAINEL=sim e NODE_ENV na lista de permissão (development ou test)', () => {
    expect(configDoDebug(base)).toMatchObject({ habilitado: true });
    expect(configDoDebug({ ...base, NODE_ENV: 'test' }).habilitado).toBe(true);
    expect(configDoDebug({ DEBUG_PAINEL: 'sim' }).habilitado).toBe(false);
    for (const NODE_ENV of ['production', 'staging', ''])
      expect(configDoDebug({ ...base, NODE_ENV }).habilitado).toBe(false);
  });

  it('exige os dados fictícios e repassa o token e a porta', () => {
    expect(configDoDebug({ ...base, DADOS_FICTICIOS: 'nao' }).habilitado).toBe(false);
    expect(configDoDebug({ ...base, DEBUG_TOKEN: 't', PORTA: '4000' })).toMatchObject({
      token: 't',
      porta: 4000,
    });
  });

  it('com DATABASE_URL só liga com DEBUG_PERMITIR_BANCO=sim', () => {
    const comBanco = { ...base, DATABASE_URL: 'postgres://u:p@h/b' };
    expect(configDoDebug(comBanco)).toMatchObject({ habilitado: false });
    expect(configDoDebug({ ...comBanco, DEBUG_PERMITIR_BANCO: 'sim' }).habilitado).toBe(true);
  });
});

describe('acesso ao debug', () => {
  const NEGADO = { codigo: 'DEBUG_RESTRITO' };

  it('desligado, as rotas nem existem (404)', async () => {
    const { app } = await montar({ habilitado: false, painelUrl: '' });
    expect((await app.inject(local({ url: '/debug/estado' }))).statusCode).toBe(404);
  });

  it('sem token: pela máquina local, com Host local; login de intermediário não libera', async () => {
    const { app } = await montar();
    expect((await app.inject(local({ url: '/debug/estado' }))).statusCode).toBe(200);
    const sessao = await app.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'gestora@cooperativa-exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
    });
    const { token } = SessaoSchema.parse(sessao.json());
    const remoto = await app.inject(
      local({
        url: '/debug/estado',
        remoteAddress: '10.0.0.7',
        headers: { authorization: `Bearer ${token}` },
      }),
    );
    expect(remoto.statusCode).toBe(403);
    expect(remoto.json()).toMatchObject(NEGADO);
  });

  it.each(['localhost', 'localhost:3333', '127.0.0.1', '[::1]:3333'])(
    'aceita Host %s',
    async (host) => {
      const { app } = await montar();
      expect(
        (await app.inject(local({ url: '/debug/estado', headers: { host } }))).statusCode,
      ).toBe(200);
    },
  );

  it.each([
    'atacante.example',
    'atacante.example:3333',
    'localhost:9999',
    '127.0.0.1.atacante.example',
  ])('recusa Host %s (DNS rebinding)', async (host) => {
    const { app } = await montar();
    const r = await app.inject(
      local({ url: '/debug/estado', remoteAddress: '127.0.0.1', headers: { host } }),
    );
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject(NEGADO);
  });

  it.each([
    ['x-forwarded-for', '192.168.0.9'],
    ['forwarded', 'for=192.168.0.9'],
    ['x-forwarded-host', 'x'],
  ])('recusa requisição repassada por proxy (%s) sem token', async (cabecalho, valor) => {
    const { app } = await montar();
    const r = await app.inject(
      local({ url: '/debug/estado', remoteAddress: '127.0.0.1', headers: { [cabecalho]: valor } }),
    );
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject(NEGADO);
  });

  it('mudança de estado exige o cabeçalho próprio ou Origin permitido (CSRF)', async () => {
    const { app } = await montar();
    const semCabecalho = { method: 'POST', url: '/debug/cenarios/pedido-de-ajuda' } as const;
    const sem = (headers: Record<string, string> = {}) => ({
      ...semCabecalho,
      headers: { host: '127.0.0.1:3333', ...headers },
    });
    for (const opcoes of [sem(), sem({ origin: 'https://atacante.example' })]) {
      const r = await app.inject(opcoes);
      expect(r.statusCode).toBe(403);
      expect(r.json()).toMatchObject(NEGADO);
    }
    expect((await app.inject(sem({ origin: 'http://localhost:5174' }))).statusCode).toBe(200);
    expect((await app.inject(sem({ 'x-produdoc-debug': '1' }))).statusCode).toBe(200);
    // leitura não precisa do cabeçalho
    expect(
      (await app.inject({ url: '/debug/estado', headers: { host: 'localhost:3333' } })).statusCode,
    ).toBe(200);
  });

  it('com DEBUG_TOKEN: exige o token, inclusive na máquina local, e vale de outra máquina', async () => {
    const { app } = await montar({ ...LIGADO, token: 'token-do-time' });
    expect((await app.inject(local({ url: '/debug/estado' }))).statusCode).toBe(403);
    expect(
      (
        await app.inject(
          local({ url: '/debug/estado', headers: { 'x-debug-token': 'errado-errado' } }),
        )
      ).statusCode,
    ).toBe(403);
    const ok = await app.inject({
      url: '/debug/estado',
      remoteAddress: '10.0.0.7',
      headers: { 'x-debug-token': 'token-do-time' },
    });
    expect(ok.statusCode).toBe(200);
  });
});

describe('só dados fictícios', () => {
  it('lista só as fichas fictícias (nunca a ficha de verdade)', async () => {
    const { pedir } = await montar();
    const { itens } = await pedir(z.object({ itens: z.array(FamiliaDoDebugSchema) }), {
      url: '/debug/familias',
    });
    expect(itens.map((f) => f.fichaId)).not.toContain('real-1');
    expect(JSON.stringify(itens)).not.toContain(TELEFONE_NAO_FICTICIO);
  });

  it('recusa mensagem simulada e conversa de telefone fora da faixa fictícia', async () => {
    const { app, estadoDoDebug } = await montar();
    const msg = await app.inject(
      local({
        method: 'POST',
        url: '/debug/mensagens',
        payload: { telefone: TELEFONE_NAO_FICTICIO, texto: 'oi' },
      }),
    );
    expect(msg.statusCode).toBe(403);
    expect(msg.json()).toMatchObject({ codigo: 'DEBUG_SO_FICTICIO' });
    const conversa = await app.inject(local({ url: `/debug/conversas/${TELEFONE_NAO_FICTICIO}` }));
    expect(conversa.statusCode).toBe(403);
    expect(estadoDoDebug?.conversas.tamanho).toBe(0);
    // faixa fictícia vale, com qualquer formatação
    const ok = await app.inject(
      local({
        method: 'POST',
        url: '/debug/mensagens',
        payload: { telefone: '(65) 99999-0999', texto: 'oi' },
      }),
    );
    expect(ok.statusCode).toBe(200);
  });

  it('o mensageiro de desenvolvimento não guarda mensagens de telefones reais (webhook)', async () => {
    const { app, estadoDoDebug } = await montar();
    const r = await app.inject({
      method: 'POST',
      url: '/webhooks/whatsapp',
      payload: webhookDe(TELEFONE_NAO_FICTICIO),
    });
    expect(r.statusCode).toBe(200);
    expect(estadoDoDebug?.conversas.telefones()).toEqual([]);
  });

  it('o telefone de cada ficha demo-* está na lista de telefones fictícios', async () => {
    const repo = new RepositorioDeFichasEmMemoria();
    await carregarDadosFicticios(repo, AGORA);
    for (const f of await repo.listar()) expect(ehTelefoneFicticio(f.telefone.valor)).toBe(true);
    expect(ehTelefoneFicticio(TELEFONE_NAO_FICTICIO)).toBe(false);
    expect(ehTelefoneFicticio('5565999990899')).toBe(false);
    expect(ehTelefoneFicticio('5565999991000')).toBe(false);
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

/**
 * Confere (sem depender de aleatoriedade) que telefone, CPF e falas não aparecem em etapas, erro nem
 * descrição. A `correlacao` é um UUID e fica de fora de propósito.
 */
function semDadosPessoais(execucoes: { correlacao: string }[], proibidos: string[]) {
  const semCorrelacao = execucoes.map(({ correlacao: _correlacao, ...resto }) => resto);
  const texto = JSON.stringify(semCorrelacao);
  for (const p of [...proibidos, '52998224725', '529.982.247-25']) expect(texto).not.toContain(p);
  expect(texto).not.toMatch(/\d{8,}/);
}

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
    semDadosPessoais(r.execucoes, ['5565999990900', '65999990900', 'oi, quero pedir crédito']);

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
    semDadosPessoais(conhecido.execucoes, ['5565999990001', '65999990001', 'o que falta']);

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

describe('relógio e correlação', () => {
  it('usa o relógio da composição (nada de new Date) e correlaciona pela execução corrente', async () => {
    const { pedir } = await montar();
    const r = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/produtor-conhecido',
    });
    expect(r.execucoes[0]?.inicio).toBe(AGORA.toISOString());
    for (const m of r.conversa.mensagens) {
      expect(m.em).toBe(AGORA.toISOString());
      expect(m.correlacao).toBe(r.execucoes[0]?.correlacao);
    }
    const [e1, e2] = (
      await Promise.all(
        ['pedido-de-ajuda', 'produtor-conhecido'].map((c) =>
          pedir(ResultadoDoDebugSchema, { method: 'POST', url: `/debug/cenarios/${c}` }),
        ),
      )
    ).map((x) => x.execucoes[0]!.correlacao);
    const conversa = await pedir(ConversaSchema, { url: '/debug/conversas/5565999990001' });
    const doEnvio = (c: string | undefined) => conversa.mensagens.filter((m) => m.correlacao === c);
    expect(doEnvio(e1)).toHaveLength(2);
    expect(doEnvio(e2)).toHaveLength(2);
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

  it('transcrição indisponível falha o áudio, mas o texto continua funcionando', async () => {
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
      ok: false,
      erro: 'Transcrição indisponível (simulada)',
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

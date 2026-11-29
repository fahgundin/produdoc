import { CarregarCatalogoInicial } from '@produdoc/aplicacao';
import {
  CifradorDeSenhaFalso,
  GeradorDeIdSequencial,
  RelogioFixo,
  RepositorioDeFichasEmMemoria,
  RepositorioDeRequisitosEmMemoria,
  RepositorioDeUsuariosEmMemoria,
  SessoesEmMemoria,
  TrilhaDeAuditoriaEmMemoria,
} from '@produdoc/aplicacao/testes';
import {
  ConversaSchema,
  ErroSchema,
  EstadoDoDebugSchema,
  ExecucaoSchema,
  FamiliaDoDebugSchema,
  FichaDetalheSchema,
  ResultadoDoDebugSchema,
  SessaoSchema,
} from '@produdoc/contratos';
import { gerarDocumentoOpenApi } from '@produdoc/contratos/openapi';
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

const LIGADO: ConfigDoDebug = { habilitado: true, painelUrl: 'http://localhost:5173', porta: 3334 };
const AGORA = new Date('2026-11-28T12:00:00Z');
/** Ficha de verdade (fora de demo-* e da faixa simulada): o debug não pode listá-la nem alterá-la. */
const TELEFONE_NAO_FICTICIO = '5511988887777';

/** Requisição como o app de debug faz: pela máquina local, com o Host da API e o cabeçalho próprio. */
const local = (opcoes: InjectOptions): InjectOptions => ({
  ...opcoes,
  headers: { host: '127.0.0.1:3334', 'x-produdoc-debug': '1', ...opcoes.headers },
});

const montar = async (debug: ConfigDoDebug = LIGADO) => {
  const repositorio = new RepositorioDeFichasEmMemoria();
  const requisitos = new RepositorioDeRequisitosEmMemoria();
  const usuarios = new RepositorioDeUsuariosEmMemoria();
  const cifrador = new CifradorDeSenhaFalso();
  await new CarregarCatalogoInicial(requisitos, new RelogioFixo(AGORA)).executar();
  await carregarDadosFicticios(repositorio, requisitos, AGORA);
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
  const {
    app: principal,
    appDebug,
    debug: estadoDoDebug,
    webhookOcioso,
  } = montarApp({
    segredoDoWebhookWhatsApp: 'segredo-de-teste',
    repositorio,
    requisitos,
    usuarios,
    cifrador,
    trilha: new TrilhaDeAuditoriaEmMemoria(),
    sessoes: new SessoesEmMemoria(),
    ids: new GeradorDeIdSequencial(),
    relogio: new RelogioFixo(AGORA),
    log: false,
    debug,
  });
  /** `app` é o listener de debug (porta própria); `principal` é a API do painel e do webhook. */
  const app = appDebug ?? principal;
  const pedir = async <T extends z.ZodType>(schema: T, opcoes: InjectOptions) => {
    const r = await app.inject(local(opcoes));
    expect(r.statusCode, r.body).toBe(200);
    return schema.parse(r.json());
  };
  return { app, principal, appDebug, pedir, estadoDoDebug, webhookOcioso };
};

const webhookDe = (telefone: string, id = 'w') => ({
  method: 'POST' as const,
  url: '/webhooks/whatsapp',
  headers: { 'x-webhook-secret': 'segredo-de-teste' },
  payload: {
    event: 'messages.upsert',
    instance: 'produdoc',
    data: {
      key: { remoteJid: `${telefone}@s.whatsapp.net`, fromMe: false, id },
      message: { conversation: 'oi' },
    },
  },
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
    expect(configDoDebug({ ...base, DEBUG_TOKEN: 't', DEBUG_PORTA: '4000' })).toMatchObject({
      token: 't',
      porta: 4000,
    });
    // padrão: 3334, e a PORTA da API principal não interfere
    expect(configDoDebug({ ...base, PORTA: '4000' }).porta).toBe(3334);
    // DEBUG_PORTA inválida ou igual à da API desliga o debug, com o motivo
    for (const DEBUG_PORTA of ['abc', '0', '70000', '3333', '1.5'])
      expect(configDoDebug({ ...base, DEBUG_PORTA }), DEBUG_PORTA).toMatchObject({
        habilitado: false,
        motivo: expect.stringContaining('DEBUG_PORTA'),
      });
    expect(configDoDebug({ ...base, PORTA: '4000', DEBUG_PORTA: '3333' }).habilitado).toBe(true);
  });

  it('com DATABASE_URL só liga com DEBUG_PERMITIR_BANCO=sim', () => {
    const comBanco = { ...base, DATABASE_URL: 'postgres://u:p@h/b' };
    expect(configDoDebug(comBanco)).toMatchObject({ habilitado: false });
    expect(configDoDebug({ ...comBanco, DEBUG_PERMITIR_BANCO: 'sim' }).habilitado).toBe(true);
  });
});

/** Todo 403 do debug tem de cumprir o schema de erro do contrato (e o código esperado). */
const confereErro = (r: { statusCode: number; json: () => unknown }, codigo: string) => {
  expect(r.statusCode).toBe(403);
  expect(ErroSchema.parse(r.json())).toMatchObject({ codigo });
};

describe('acesso ao debug', () => {
  it('desligado, não existe listener de debug e a API principal responde 404', async () => {
    const { principal, appDebug } = await montar({ habilitado: false, painelUrl: '' });
    expect(appDebug).toBeUndefined();
    expect((await principal.inject(local({ url: '/debug/estado' }))).statusCode).toBe(404);
  });

  it('com o debug ligado, a API principal continua sem nenhuma rota /debug (404)', async () => {
    const { principal, appDebug } = await montar();
    await principal.ready();
    await appDebug?.ready();
    expect(principal.printRoutes()).not.toMatch(/debug/);
    expect(appDebug?.printRoutes()).toMatch(/debug/);
    const r = await principal.inject(local({ method: 'POST', url: '/debug/cenarios/x' }));
    expect(r.statusCode).toBe(404);
  });

  it('fechar a API principal fecha o listener de debug', async () => {
    const { principal, appDebug } = await montar();
    await appDebug!.listen({ port: 0, host: '127.0.0.1' });
    expect(appDebug!.server.listening).toBe(true);
    await principal.close();
    expect(appDebug!.server.listening).toBe(false);
  });

  it('o listener de debug não serve as rotas do painel nem o webhook', async () => {
    const { app } = await montar();
    expect((await app.inject(local({ url: '/fichas' }))).statusCode).toBe(404);
    expect((await app.inject(webhookDe('5565999990001'))).statusCode).toBe(404);
  });

  it('sem token: pela máquina local, com Host local; login de intermediário não libera', async () => {
    const { app, principal } = await montar();
    expect((await app.inject(local({ url: '/debug/estado' }))).statusCode).toBe(200);
    const sessao = await principal.inject({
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
    confereErro(remoto, 'DEBUG_RESTRITO');
  });

  it.each([
    'localhost',
    'localhost:3334',
    '127.0.0.1',
    '[::1]',
    '[::1]:3334',
    'LOCALHOST:3334',
    'LocalHost',
  ])('aceita Host %s', async (host) => {
    const { app } = await montar();
    expect((await app.inject(local({ url: '/debug/estado', headers: { host } }))).statusCode).toBe(
      200,
    );
  });

  it.each([
    'atacante.example',
    'atacante.example:3334',
    'localhost:9999',
    'localhost:3333',
    '127.0.0.1.atacante.example',
  ])('recusa Host %s (DNS rebinding)', async (host) => {
    const { app } = await montar();
    const r = await app.inject(
      local({ url: '/debug/estado', remoteAddress: '127.0.0.1', headers: { host } }),
    );
    confereErro(r, 'DEBUG_RESTRITO');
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
    confereErro(r, 'DEBUG_RESTRITO');
  });

  it('mudança de estado exige o cabeçalho próprio ou Origin permitido (CSRF)', async () => {
    const { app } = await montar();
    const semCabecalho = { method: 'POST', url: '/debug/cenarios/pedido-de-ajuda' } as const;
    const sem = (headers: Record<string, string> = {}) => ({
      ...semCabecalho,
      headers: { host: '127.0.0.1:3334', ...headers },
    });
    for (const opcoes of [
      sem(),
      sem({ origin: 'https://atacante.example' }),
      sem({ origin: 'null' }),
    ]) {
      const r = await app.inject(opcoes);
      confereErro(r, 'DEBUG_RESTRITO');
    }
    expect((await app.inject(sem({ origin: 'http://localhost:5174' }))).statusCode).toBe(200);
    expect((await app.inject(sem({ 'x-produdoc-debug': '1' }))).statusCode).toBe(200);
    // leitura não precisa do cabeçalho
    expect(
      (await app.inject({ url: '/debug/estado', headers: { host: 'localhost:3334' } })).statusCode,
    ).toBe(200);
  });

  it('com DEBUG_TOKEN a regra de CSRF continua valendo nas mudanças de estado', async () => {
    const { app } = await montar({ ...LIGADO, token: 'token-do-time' });
    const comToken = (headers: Record<string, string>) => ({
      method: 'POST' as const,
      url: '/debug/cenarios/pedido-de-ajuda',
      headers: { host: '127.0.0.1:3334', 'x-debug-token': 'token-do-time', ...headers },
    });
    for (const headers of [{}, { origin: 'https://atacante.example' }, { origin: 'null' }])
      confereErro(await app.inject(comToken(headers)), 'DEBUG_RESTRITO');
    expect((await app.inject(comToken({ 'x-produdoc-debug': '1' }))).statusCode).toBe(200);
    expect((await app.inject(comToken({ origin: 'http://localhost:5174' }))).statusCode).toBe(200);
  });

  it('com DEBUG_TOKEN: exige o token, inclusive na máquina local, e as checagens locais continuam valendo', async () => {
    const { app } = await montar({ ...LIGADO, token: 'token-do-time' });
    expect((await app.inject(local({ url: '/debug/estado' }))).statusCode).toBe(403);
    expect(
      (
        await app.inject(
          local({ url: '/debug/estado', headers: { 'x-debug-token': 'errado-errado' } }),
        )
      ).statusCode,
    ).toBe(403);
    const comToken = { 'x-debug-token': 'token-do-time' };
    expect((await app.inject(local({ url: '/debug/estado', headers: comToken }))).statusCode).toBe(
      200,
    );
    // o token não é alternativa às checagens locais: Host, IP e proxy continuam recusados
    for (const opcoes of [
      { headers: { ...comToken, host: 'atacante.example' } },
      { headers: comToken, remoteAddress: '10.0.0.7' },
      { headers: { ...comToken, 'x-forwarded-for': '192.168.0.9' } },
    ])
      confereErro(await app.inject(local({ url: '/debug/estado', ...opcoes })), 'DEBUG_RESTRITO');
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
    confereErro(msg, 'DEBUG_SO_FICTICIO');
    const conversa = await app.inject(local({ url: `/debug/conversas/${TELEFONE_NAO_FICTICIO}` }));
    confereErro(conversa, 'DEBUG_SO_FICTICIO');
    expect(estadoDoDebug?.conversas.tamanho).toBe(0);
    // formatações do mesmo número da ficha de verdade também são recusadas
    for (const t of ['(11) 98888-7777', '+55 11 98888-7777']) {
      const r = await app.inject(
        local({ method: 'POST', url: '/debug/mensagens', payload: { telefone: t, texto: 'oi' } }),
      );
      confereErro(r, 'DEBUG_SO_FICTICIO');
    }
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
    const { principal, estadoDoDebug, webhookOcioso } = await montar();
    const r = await principal.inject(webhookDe(TELEFONE_NAO_FICTICIO));
    await webhookOcioso();
    expect(r.statusCode).toBe(200);
    expect(estadoDoDebug?.conversas.telefones()).toEqual([]);
  });

  it('o telefone de cada ficha demo-* está na lista de telefones fictícios', async () => {
    const repo = new RepositorioDeFichasEmMemoria();
    const requisitos = new RepositorioDeRequisitosEmMemoria();
    await new CarregarCatalogoInicial(requisitos, new RelogioFixo(AGORA)).executar();
    await carregarDadosFicticios(repo, requisitos, AGORA);
    for (const f of await repo.listar()) expect(ehTelefoneFicticio(f.telefone.valor)).toBe(true);
    expect(ehTelefoneFicticio(TELEFONE_NAO_FICTICIO)).toBe(false);
    expect(ehTelefoneFicticio('5565999990899')).toBe(false);
    expect(ehTelefoneFicticio('5565999991000')).toBe(false);
  });
});

describe('estado e adaptadores', () => {
  // O app de debug manda o cabeçalho JSON mesmo nos POST sem corpo (#129).
  it('verifica os adaptadores com cabeçalho JSON e sem corpo', async () => {
    const { pedir } = await montar();
    await pedir(EstadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/adaptadores/verificacao',
      headers: { 'content-type': 'application/json' },
    });
  });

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
    const { principal, pedir } = await montar();
    const conhecido = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/produtor-conhecido',
    });
    expect(conhecido.execucoes[0]).toMatchObject({
      ok: true,
      acao: 'proximo-passo-enviado',
      fichaId: 'demo-1',
    });
    expect(conhecido.conversa.ficha?.proximoPasso?.id).toBe('car');
    semDadosPessoais(conhecido.execucoes, ['5565999990001', '65999990001', 'o que falta']);

    const sessao = await principal.inject({
      method: 'POST',
      url: '/sessoes',
      payload: { email: 'tecnica@cooperativa-exemplo.org', senha: SENHA_DE_DEMONSTRACAO },
    });
    const painel = await principal.inject({
      url: '/fichas/demo-1',
      headers: { authorization: `Bearer ${SessaoSchema.parse(sessao.json()).token}` },
    });
    expect(FichaDetalheSchema.parse(painel.json()).id).toBe('demo-1');

    const mudanca = await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/cenarios/mudanca-do-proximo-documento',
    });
    expect(mudanca.execucoes[0]).toMatchObject({ ok: true, acao: 'documento car conferido' });
    expect(mudanca.conversa.ficha?.proximoPasso?.id).toBe('consulta-embargo');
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
    await pedir(ResultadoDoDebugSchema, {
      method: 'POST',
      url: '/debug/mensagens',
      payload: { telefone: '(65) 99999-0950', nomePerfil: 'Dona Simulada', texto: 'sim' },
    });
    const conversa = await pedir(ConversaSchema, { url: '/debug/conversas/5565999990950' });
    expect(conversa.ficha?.nomeResponsavel).toBe('Dona Simulada');
    const execucoes = await pedir(z.object({ itens: z.array(ExecucaoSchema) }), {
      url: '/debug/execucoes',
    });
    expect(execucoes.itens).toHaveLength(2);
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
    const { principal, pedir, webhookOcioso } = await montar();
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

    // O webhook real responde 200 mesmo quando o envio falha depois.
    const webhook = await principal.inject(webhookDe('5565999990001'));
    await webhookOcioso();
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

describe('contrato OpenAPI do debug', () => {
  const doc = gerarDocumentoOpenApi();
  interface Operacao {
    parameters?: { in: string; name: string }[];
    responses: Record<string, { description: string }>;
  }
  const operacao = (metodo: 'get' | 'post' | 'put', caminho: string) =>
    (doc.paths as unknown as Record<string, Record<string, Operacao | undefined>>)[caminho]?.[
      metodo
    ] as Operacao;

  it('POST e PUT declaram o cabeçalho x-produdoc-debug; GET não', () => {
    const cabecalhos = (op: Operacao) =>
      (op.parameters ?? []).filter((p) => p.in === 'header').map((p) => p.name);
    expect(cabecalhos(operacao('post', '/debug/mensagens'))).toContain('x-produdoc-debug');
    expect(cabecalhos(operacao('put', '/debug/simulacoes'))).toContain('x-produdoc-debug');
    expect(cabecalhos(operacao('post', '/debug/cenarios/{cenario}'))).toContain('x-produdoc-debug');
    expect(cabecalhos(operacao('get', '/debug/estado'))).toEqual([]);
  });

  it('declara o servidor do listener de debug nas rotas /debug/* (e só nelas)', () => {
    const paths = doc.paths as unknown as Record<
      string,
      Record<string, { servers?: { url: string }[] } | undefined>
    >;
    for (const [caminho, itens] of Object.entries(paths))
      for (const op of Object.values(itens)) {
        const urls = op?.servers?.map((x) => x.url);
        if (caminho.startsWith('/debug/')) expect(urls, caminho).toEqual(['http://127.0.0.1:3334']);
        else expect(urls, caminho).toBeUndefined();
      }
  });

  it('o cabeçalho x-produdoc-debug não é obrigatório (o Origin do app de debug também libera)', () => {
    const cab = operacao('post', '/debug/mensagens').parameters?.find(
      (p) => p.name === 'x-produdoc-debug',
    ) as { required?: boolean } | undefined;
    expect(cab?.required).toBeFalsy();
  });

  it('descreve o 403 DEBUG_SO_FICTICIO em mensagens e conversas, e o 403 de acesso nas demais', () => {
    for (const op of [
      operacao('post', '/debug/mensagens'),
      operacao('get', '/debug/conversas/{telefone}'),
    ])
      expect(op.responses['403']?.description).toContain('DEBUG_SO_FICTICIO');
    expect(operacao('get', '/debug/estado').responses['403']?.description).toContain(
      'DEBUG_RESTRITO',
    );
  });
});

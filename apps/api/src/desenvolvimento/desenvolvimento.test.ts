import { describe, expect, it } from 'vitest';
import { Conversas } from './estado';
import { Diagnostico } from './diagnostico';
import { resumoDoErro, semDadosDeConexao } from '../privacidade';
import { Rastreador, semDadosPessoais } from './rastreamento';

const agora = () => new Date('2026-11-28T12:00:00Z');

describe('semDadosPessoais', () => {
  it.each([
    ['telefone 5565999990001 inválido', 'telefone *** inválido'],
    ['CPF 529.982.247-25', 'CPF ***'],
    ['ficha demo-1 em 2026', 'ficha demo-1 em 2026'],
    ['criada em 2026-11-28 12:30:45', 'criada em 2026-11-28 12:30:45'],
  ])('%s → %s', (entrada, saida) => {
    expect(semDadosPessoais(entrada)).toBe(saida);
  });
});

describe('Diagnostico', () => {
  it('verificação com erro marca o adaptador como "erro" e guarda o detalhe', async () => {
    const d = new Diagnostico(
      [
        {
          porta: 'banco',
          adaptador: 'PostgreSQL',
          tipo: 'real',
          verificar: async () => {
            throw new Error('connect ECONNREFUSED');
          },
        },
        { porta: 'whatsapp', adaptador: 'Cloud API', tipo: 'nao-configurado' },
      ],
      () => new Date('2026-11-28T12:00:00Z'),
    );
    expect(d.estado().map((a) => a.estado)).toEqual(['real', 'nao-configurado']);
    const [banco, whatsapp] = await d.verificarTodos();
    expect(banco).toMatchObject({
      estado: 'erro',
      ultimaVerificacao: { ok: false, detalhe: 'connect ECONNREFUSED' },
    });
    expect(whatsapp?.ultimaVerificacao).toBeUndefined();
  });
});

describe('Rastreador', () => {
  it('registra etapas das portas, erro da execução e guarda só as últimas', async () => {
    const r = new Rastreador(agora, 2);
    const porta = r.rastrear('porta', {
      ok: async () => 1,
      falha: async () => {
        throw new Error('quebrou 5565999990001');
      },
    });
    const { execucao } = await r.executar('teste', async () => {
      await porta.ok();
      await porta.falha();
    });
    expect(execucao).toMatchObject({ ok: false, erro: 'quebrou ***' });
    expect(execucao.etapas.map((e) => [e.nome, e.ok])).toEqual([
      ['porta.ok', true],
      ['porta.falha', false],
    ]);
    await r.executar('b', async () => undefined);
    await r.executar('c', async () => undefined);
    expect(r.execucoes().map((e) => e.descricao)).toEqual(['c', 'b']);
  });

  it('fora de uma execução, a porta rastreada funciona normalmente sem registrar nada', async () => {
    const r = new Rastreador(agora);
    expect(await r.rastrear('p', { soma: async (a: number) => a + 1 }).soma(1)).toBe(2);
    expect(r.execucoes()).toEqual([]);
  });
});

describe('Rastreador: correlação e métodos síncronos', () => {
  it('a correlação corrente vem do contexto da execução, separada entre execuções simultâneas', async () => {
    const r = new Rastreador(agora);
    expect(r.correlacaoAtual()).toBeUndefined();
    const vistas: string[] = [];
    const [a, b] = await Promise.all([
      r.executar('a', async () => {
        await new Promise((ok) => setTimeout(ok, 5));
        vistas.push(r.correlacaoAtual()!);
      }),
      r.executar('b', async () => {
        vistas.push(r.correlacaoAtual()!);
      }),
    ]);
    expect(vistas.sort()).toEqual([a.execucao.correlacao, b.execucao.correlacao].sort());
    expect(a.execucao.correlacao).not.toBe(b.execucao.correlacao);
  });

  it('método síncrono da porta continua síncrono e vira etapa', async () => {
    const r = new Rastreador(agora);
    const porta = r.rastrear('p', {
      dobro: (n: number) => n * 2,
      quebra: () => {
        throw new Error('ruim');
      },
    });
    const { execucao } = await r.executar('s', async () => {
      expect(porta.dobro(2)).toBe(4);
      expect(() => porta.quebra()).toThrow('ruim');
    });
    expect(execucao.etapas.map((e) => [e.nome, e.ok])).toEqual([
      ['p.dobro', true],
      ['p.quebra', false],
    ]);
  });
});

describe('Conversas', () => {
  it('guarda só as últimas mensagens (limite de tamanho)', () => {
    const c = new Conversas(3);
    for (let i = 0; i < 5; i += 1)
      c.registrar({ telefone: '5565999990001', direcao: 'recebida', texto: `m${i}`, em: agora() });
    expect(c.doTelefone('5565999990001').map((m) => m.texto)).toEqual(['m2', 'm3', 'm4']);
  });
});

describe('semDadosDeConexao', () => {
  it.each([
    ['falha em postgres://usuario:senha@db.interno:5432/produdoc', 'falha em [url]'],
    ['getaddrinfo ENOTFOUND db.interno', 'getaddrinfo ENOTFOUND [host]'],
    ['connect ECONNREFUSED 10.1.2.3:5432', 'connect ECONNREFUSED [ip]'],
    [
      'password authentication failed for user "admin"',
      'password authentication failed for user "***"',
    ],
    ['relation "public.fichas" does not exist', 'relation "public.fichas" does not exist'],
    ['falha em rastreamento.ts às 12:30:45', 'falha em rastreamento.ts às 12:30:45'],
    ['erro em 2026-11-28', 'erro em 2026-11-28'],
    ['connect ECONNREFUSED fe80::1:5432', 'connect ECONNREFUSED [ip]'],
    ['falha em db.interno.example:5432', 'falha em [host]'],
    [
      'host=db.interno user=admin password=segredo dbname=x',
      'host=*** user=*** password=*** dbname=***',
    ],
    ['Password=abc senha=xyz', 'Password=*** senha=***'],
    ["password='se gredo' user=x", 'password=*** user=***'],
    ['password="a b c" dbname=d', 'password=*** dbname=***'],
    ['PGPASSWORD=xyz sslpassword=abc', 'PGPASSWORD=*** sslpassword=***'],
    ['em 2026-11-28T12:30:45.123Z falhou', 'em 2026-11-28T12:30:45.123Z falhou'],
    ['erro em api.test.ts', 'erro em api.test.ts'],
  ])('%s', (entrada, saida) => {
    expect(semDadosDeConexao(entrada)).toBe(saida);
  });

  it('o diagnóstico não mostra usuário, senha nem host da conexão', async () => {
    const d = new Diagnostico(
      [
        {
          porta: 'banco',
          adaptador: 'PostgreSQL',
          tipo: 'real',
          verificar: async () => {
            throw Object.assign(
              new Error('falhou postgres://usuario:segredo@db.interno/x user "usuario" 10.0.0.9'),
              { code: '28P01' },
            );
          },
        },
      ],
      agora,
    );
    const [banco] = await d.verificarTodos();
    const detalhe = banco?.ultimaVerificacao?.detalhe ?? '';
    for (const vazamento of ['usuario', 'segredo', 'db.interno', '10.0.0.9'])
      expect(detalhe).not.toContain(vazamento);
    expect(detalhe).toContain('28P01');
  });
});

describe('resumoDoErro (logs do webhook)', () => {
  it('mantém nome, código e mensagem sem número, e descarta o detail do pg', () => {
    const erro = Object.assign(new Error('duplicate key 5565999990001'), {
      code: '23505',
      detail: 'Key (telefone)=(5565999990001) already exists.',
    });
    const resumo = resumoDoErro(erro);
    expect(resumo).toEqual({ nome: 'Error', codigo: '23505', mensagem: 'duplicate key ***' });
    expect(JSON.stringify(resumo)).not.toContain('5565');
  });
});

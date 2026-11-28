import { describe, expect, it } from 'vitest';
import { Diagnostico } from './diagnostico';
import { Rastreador, semDadosPessoais } from './rastreamento';

describe('semDadosPessoais', () => {
  it.each([
    ['telefone 5565999990001 inválido', 'telefone *** inválido'],
    ['CPF 529.982.247-25', 'CPF ***'],
    ['ficha demo-1 em 2026', 'ficha demo-1 em 2026'],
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
    const r = new Rastreador(2);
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
    const r = new Rastreador();
    expect(await r.rastrear('p', { soma: async (a: number) => a + 1 }).soma(1)).toBe(2);
    expect(r.execucoes()).toEqual([]);
  });
});

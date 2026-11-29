import type { CaixaDeEntrada, CaixaDeSaida, MensagemRecebida } from '@produdoc/aplicacao';
import { beforeEach, describe, expect, it } from 'vitest';

/** Bateria de contrato das caixas do WhatsApp (#47). Memória e PostgreSQL passam exatamente nela. */
export interface Caixas {
  entrada: CaixaDeEntrada;
  saida: CaixaDeSaida;
}

const t0 = new Date('2026-11-28T12:00:00.000Z');
const depois = (ms: number) => new Date(t0.getTime() + ms);
const msg: MensagemRecebida = {
  tipo: 'texto',
  id: 'A1',
  telefone: '5565999990009',
  texto: 'oi',
};

export function contratoDasCaixas(nome: string, criar: () => Promise<Caixas>) {
  describe(`caixas do WhatsApp (${nome})`, () => {
    let c: Caixas;
    beforeEach(async () => {
      c = await criar();
    });

    describe('entrada', () => {
      it('registrar é idempotente, inclusive concorrente', async () => {
        const r = await Promise.all([
          c.entrada.registrar('i:1', msg, t0),
          c.entrada.registrar('i:1', msg, t0),
          c.entrada.registrar('i:1', msg, t0),
        ]);
        expect(r.filter((x) => x === 'nova')).toHaveLength(1);
        expect(await c.entrada.pendentes(t0, 10)).toEqual(['i:1']);
      });

      it('reivindicar é atômico e soma a tentativa; guarda a mensagem intacta', async () => {
        await c.entrada.registrar('i:1', msg, t0);
        const r = await Promise.all([
          c.entrada.reivindicar('i:1', t0),
          c.entrada.reivindicar('i:1', t0),
        ]);
        expect(r.filter(Boolean)).toHaveLength(1);
        expect(r.find(Boolean)).toMatchObject({
          chave: 'i:1',
          estado: 'em-processamento',
          tentativas: 1,
          mensagem: msg,
        });
        expect(await c.entrada.pendentes(t0, 10)).toEqual([]);
      });

      it('remetente devolve o telefone enquanto a mensagem está guardada', async () => {
        await c.entrada.registrar('i:1', msg, t0);
        expect(await c.entrada.remetente('i:1')).toBe(msg.telefone);
        expect(await c.entrada.remetente('i:outra')).toBeUndefined();
        await c.entrada.reivindicar('i:1', t0);
        await c.entrada.concluir('i:1', t0);
        expect(await c.entrada.remetente('i:1')).toBeUndefined();
      });

      it('concluir apaga a mensagem e tira da fila', async () => {
        await c.entrada.registrar('i:1', msg, t0);
        await c.entrada.reivindicar('i:1', t0);
        await c.entrada.concluir('i:1', depois(1000));
        expect(await c.entrada.reivindicar('i:1', depois(2000))).toBeUndefined();
        expect(await c.entrada.registrar('i:1', msg, depois(3000))).toBe('repetida');
        expect(await c.entrada.pendentes(depois(9e6), 10)).toEqual([]);
      });

      it('falhar agenda a próxima tentativa; só volta depois da espera', async () => {
        await c.entrada.registrar('i:1', msg, t0);
        await c.entrada.reivindicar('i:1', t0);
        await c.entrada.falhar('i:1', 'Error', depois(60_000), t0);
        expect(await c.entrada.pendentes(depois(59_000), 10)).toEqual([]);
        expect(await c.entrada.reivindicar('i:1', depois(59_000))).toBeUndefined();
        expect(await c.entrada.pendentes(depois(60_000), 10)).toEqual(['i:1']);
        expect(await c.entrada.reivindicar('i:1', depois(60_000))).toMatchObject({
          tentativas: 2,
          erro: 'Error',
        });
      });

      it('esgotada fica listada com a mensagem e só volta por reabrir', async () => {
        await c.entrada.registrar('i:1', msg, t0);
        await c.entrada.reivindicar('i:1', t0);
        await c.entrada.falhar('i:1', 'Error', null, t0);
        expect(await c.entrada.pendentes(depois(9e9), 10)).toEqual([]);
        expect(await c.entrada.esgotadas()).toMatchObject([
          { chave: 'i:1', estado: 'esgotada', mensagem: msg },
        ]);
        expect(await c.entrada.reabrir('i:1', depois(1000))).toBe(true);
        expect(await c.entrada.reabrir('i:1', depois(1000))).toBe(false);
        expect(await c.entrada.reivindicar('i:1', depois(1000))).toMatchObject({ tentativas: 1 });
      });

      it('recupera o que ficou preso e esgota quem já gastou as tentativas', async () => {
        await c.entrada.registrar('i:1', msg, t0);
        await c.entrada.registrar('i:2', msg, t0);
        await c.entrada.reivindicar('i:1', t0);
        await c.entrada.reivindicar('i:2', t0);
        await c.entrada.falhar('i:2', 'Error', t0, t0);
        await c.entrada.reivindicar('i:2', t0);
        expect(await c.entrada.recuperarInterrompidas(depois(-1), 2, depois(500))).toEqual([]);
        const tocadas = await c.entrada.recuperarInterrompidas(depois(1000), 2, depois(2000));
        expect([...tocadas].sort()).toEqual(['i:1', 'i:2']);
        expect(await c.entrada.pendentes(depois(2000), 10)).toEqual(['i:1']);
        expect((await c.entrada.esgotadas()).map((e) => e.chave)).toEqual(['i:2']);
      });

      it('pendentes vem dos mais antigos e respeita o limite', async () => {
        await c.entrada.registrar('i:b', msg, depois(2000));
        await c.entrada.registrar('i:a', msg, depois(1000));
        await c.entrada.registrar('i:c', msg, depois(3000));
        expect(await c.entrada.pendentes(depois(9000), 2)).toEqual(['i:a', 'i:b']);
      });
    });

    describe('saída', () => {
      const r = { chave: 'x:resposta', fichaId: 'f1', telefone: '5565999990009', texto: 'Olá' };

      it('agendar é idempotente e buscar devolve a intenção', async () => {
        expect(await c.saida.agendar(r, t0)).toBe('nova');
        expect(await c.saida.agendar({ ...r, texto: 'outro' }, t0)).toBe('repetida');
        expect(await c.saida.buscar('x:resposta')).toMatchObject({ ...r, estado: 'pendente' });
        expect(await c.saida.buscar('nao-existe')).toBeUndefined();
      });

      it('reivindicar é atômico; confirmar apaga o texto e encerra', async () => {
        await c.saida.agendar(r, t0);
        const rs = await Promise.all([
          c.saida.reivindicar(r.chave, t0),
          c.saida.reivindicar(r.chave, t0),
        ]);
        expect(rs.filter(Boolean)).toHaveLength(1);
        await c.saida.confirmar(r.chave, depois(1000));
        expect(await c.saida.buscar(r.chave)).toMatchObject({ estado: 'enviada', texto: '' });
        expect(await c.saida.pendentes(depois(9e6), 10)).toEqual([]);
        expect(await c.saida.reivindicar(r.chave, depois(9e6))).toBeUndefined();
      });

      it('falhar volta a pendente depois da espera; sem próxima, esgota e permite reabrir', async () => {
        await c.saida.agendar(r, t0);
        await c.saida.reivindicar(r.chave, t0);
        await c.saida.falhar(r.chave, 'Error', depois(60_000), t0);
        expect(await c.saida.pendentes(depois(59_000), 10)).toEqual([]);
        expect(await c.saida.pendentes(depois(60_000), 10)).toEqual([r.chave]);
        await c.saida.reivindicar(r.chave, depois(60_000));
        await c.saida.falhar(r.chave, 'Error', null, depois(60_000));
        expect(await c.saida.esgotadas()).toMatchObject([
          { chave: r.chave, estado: 'esgotada', tentativas: 2, texto: 'Olá' },
        ]);
        expect(await c.saida.reabrir(r.chave, depois(70_000))).toBe(true);
        expect(await c.saida.reabrir(r.chave, depois(70_000))).toBe(false);
        expect(await c.saida.pendentes(depois(70_000), 10)).toEqual([r.chave]);
      });

      it('recupera resposta presa em "enviando"', async () => {
        await c.saida.agendar(r, t0);
        await c.saida.reivindicar(r.chave, t0);
        expect(await c.saida.recuperarInterrompidas(depois(1000), 3, depois(2000))).toEqual([
          r.chave,
        ]);
        expect(await c.saida.pendentes(depois(2000), 10)).toEqual([r.chave]);
      });
    });
  });
}

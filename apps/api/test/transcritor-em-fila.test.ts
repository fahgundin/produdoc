import { describe, expect, it } from 'vitest';
import { TranscritorEmFila } from '../src/adaptadores/saida/transcritor-em-fila';

describe('TranscritorEmFila', () => {
  it('transcreve um áudio por vez e segue depois de uma falha', async () => {
    let emCurso = 0;
    let pico = 0;
    const transcritor = new TranscritorEmFila({
      transcrever: async (referencia) => {
        pico = Math.max(pico, (emCurso += 1));
        await new Promise((resolver) => setTimeout(resolver, 5));
        emCurso -= 1;
        if (referencia === 'ruim') throw new Error('falhou');
        return { texto: referencia, confianca: 1 };
      },
    });
    const r = await Promise.allSettled(['a', 'ruim', 'b'].map((x) => transcritor.transcrever(x)));
    expect(pico).toBe(1);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  });
});

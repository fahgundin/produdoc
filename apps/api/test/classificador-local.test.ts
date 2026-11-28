import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClassificadorLocal } from '../src/adaptadores/saida/classificador-local';

let pasta: string;
let abertos: ClassificadorLocal[] = [];
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'produdoc-intencao-'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  for (const c of abertos) c.encerrar();
  abertos = [];
  vi.restoreAllMocks();
  await rm(pasta, { recursive: true, force: true });
});

/** Processo falso no lugar do Python com o modelo: uma linha de resposta por linha recebida. */
const classificador = async (corpo: string, tempoLimiteMs = 5_000) => {
  const python = join(pasta, 'python');
  await writeFile(python, `#!/bin/sh\necho x >> ${join(pasta, 'partidas')}\n${corpo}\n`);
  await chmod(python, 0o755);
  const c = new ClassificadorLocal({ python, script: 's.py', modelo: 'm.gguf', tempoLimiteMs });
  abertos.push(c);
  return c;
};
const responde = (json: string) => `while read -r linha; do echo '${json}'; done`;

describe('ClassificadorLocal', () => {
  it('devolve a intenção e reaproveita o processo', async () => {
    const c = await classificador(responde('{"intencao":"fazer_caf"}'));
    expect(await c.classificar('quero o CAF')).toBe('fazer-caf');
    expect(await c.classificar('de novo')).toBe('fazer-caf');
    expect(await readFile(join(pasta, 'partidas'), 'utf8')).toBe('x\n');
  });

  it.each(['{"intencao":"nenhuma"}', '{"intencao":"aprovar_credito"}'])(
    'fora da lista (%s): sem intenção',
    async (json) => {
      const c = await classificador(responde(json));
      expect(await c.classificar('oi')).toBeUndefined();
    },
  );

  it('pedidos simultâneos recebem cada um a sua resposta', async () => {
    const c = await classificador(
      'while read -r l; do case "$l" in *um*) echo \'{"intencao":"ajuda"}\';; *) echo \'{"intencao":"fazer_car"}\';; esac; done',
    );
    expect(await Promise.all([c.classificar('um'), c.classificar('dois')])).toEqual([
      'ajuda',
      'fazer-car',
    ]);
  });

  it.each([
    ['processo que morre', 'exit 1'],
    ['saída que não é JSON', responde('oi')],
    ['demora demais', 'sleep 5'],
  ])('%s: rejeita e sobe de novo no pedido seguinte', async (_caso, corpo) => {
    const c = await classificador(corpo, 300);
    await expect(c.classificar('a')).rejects.toThrow('não foi possível classificar');
    await expect(c.classificar('b')).rejects.toThrow('não foi possível classificar');
    expect(await readFile(join(pasta, 'partidas'), 'utf8')).toBe('x\nx\n');
  });

  it('programa ausente: rejeita', async () => {
    const c = new ClassificadorLocal({ python: '/nao/existe', script: 's', modelo: 'm' });
    await expect(c.classificar('a')).rejects.toThrow('não foi possível classificar');
  });
});

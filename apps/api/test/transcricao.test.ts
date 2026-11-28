import { existsSync } from 'node:fs';
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DescarteDeAudioLocal } from '../src/adaptadores/saida/audios-locais';
import { apagarAudiosVencidos } from '../src/adaptadores/saida/retencao-de-audios';
import { TranscritorFasterWhisper } from '../src/adaptadores/saida/transcritor-faster-whisper';
import { TranscritorIndisponivel } from '../src/adaptadores/saida/transcritor-indisponivel';
import { transcritorDoAmbiente } from '../src/composicao';

let pasta: string;
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'produdoc-audio-'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(pasta, { recursive: true, force: true });
});

/** Faz o papel do script Python: o Node executa um programa falso, sem modelo nenhum. */
const comScript = async (codigo: string, tempoLimiteMs = 5000) => {
  const script = join(pasta, 'falso.cjs');
  await writeFile(script, codigo);
  await writeFile(join(pasta, 'a.ogg'), 'x');
  return new TranscritorFasterWhisper({
    pastaDeAudios: pasta,
    python: process.execPath,
    script,
    tempoLimiteMs,
  });
};

describe('TranscritorFasterWhisper', () => {
  it('entrega ao script o caminho do áudio e devolve texto e confiança', async () => {
    const t = await comScript(
      'console.log(JSON.stringify({ texto: process.argv[2], confianca: 0.8 }))',
    );
    expect(await t.transcrever('a.ogg')).toEqual({ texto: join(pasta, 'a.ogg'), confianca: 0.8 });
  });

  it.each(['../a.ogg', '/etc/passwd', 'sub/a.ogg', '..', '-h', 'nao-existe.ogg'])(
    'recusa a referência %s',
    async (referencia) => {
      const t = await comScript('console.log(JSON.stringify({ texto: "x", confianca: 1 }))');
      await expect(t.transcrever(referencia)).rejects.toThrow();
    },
  );

  it.each([
    ['script quebra', 'process.exit(1)'],
    ['saída não é JSON', 'console.log("oi")'],
    ['saída incompleta', 'console.log("{}")'],
    ['demora demais', 'setTimeout(() => {}, 10000)'],
  ])('falha quando o %s', async (_caso, codigo) => {
    const t = await comScript(codigo, 500);
    await expect(t.transcrever('a.ogg')).rejects.toThrow();
  });
});

describe('transcritorDoAmbiente', () => {
  it('sem configuração, a transcrição fica indisponível e falha', async () => {
    const t = transcritorDoAmbiente({});
    expect(t).toBeInstanceOf(TranscritorIndisponivel);
    await expect(t.transcrever('a.ogg')).rejects.toThrow();
  });

  it('com Python e pasta de áudios, usa o faster-whisper', () => {
    const t = transcritorDoAmbiente({ TRANSCRICAO_PYTHON: 'python3', AUDIO_PASTA: pasta });
    expect(t).toBeInstanceOf(TranscritorFasterWhisper);
  });
});

describe('apagarAudiosVencidos', () => {
  it('apaga só áudios mais velhos que o prazo', async () => {
    const agora = new Date('2026-11-28T12:00:00Z');
    const criar = async (nome: string, diasAtras: number) => {
      const caminho = join(pasta, nome);
      await writeFile(caminho, 'x');
      const data = new Date(agora.getTime() - diasAtras * 86_400_000);
      await utimes(caminho, data, data);
      return caminho;
    };
    const velho = await criar('velho.ogg', 8);
    const novo = await criar('novo.ogg', 6);
    const outro = await criar('anotacao.txt', 100);

    expect(await apagarAudiosVencidos(pasta, 7, agora)).toBe(1);
    expect([velho, novo, outro].map((c) => existsSync(c))).toEqual([false, true, true]);
  });
});

describe('DescarteDeAudioLocal', () => {
  it('apaga o áudio, aceita que não exista e não sai da pasta', async () => {
    const caminho = join(pasta, 'a.ogg');
    await writeFile(caminho, 'x');
    const descarte = new DescarteDeAudioLocal(pasta);
    await descarte.descartar('a.ogg');
    await descarte.descartar('a.ogg');
    await descarte.descartar('../fora.ogg');
    await new DescarteDeAudioLocal(undefined).descartar('a.ogg');
    expect(existsSync(caminho)).toBe(false);
  });
});

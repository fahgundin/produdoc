import { readFile, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { DescarteDeAudio, LeituraDeAudio } from '@produdoc/aplicacao';

/** A referência vem de fora (webhook): nada que não seja um nome simples de arquivo é aceito. */
export function caminhoDoAudio(pasta: string, referencia: string): string {
  if (referencia !== basename(referencia) || /^[.-]/.test(referencia)) {
    throw new Error('referência de áudio inválida');
  }
  return join(pasta, referencia);
}

/** Apaga o arquivo na pasta de áudios. Sem pasta configurada, não há o que apagar. */
export class DescarteDeAudioLocal implements DescarteDeAudio {
  constructor(private readonly pasta: string | undefined) {}

  async descartar(referenciaDoAudio: string): Promise<void> {
    if (!this.pasta) return;
    try {
      await rm(caminhoDoAudio(this.pasta, referenciaDoAudio), { force: true });
    } catch (erro) {
      // A retenção por prazo ainda apaga o que sobrar.
      console.error(`[audio] não foi possível descartar (${(erro as { code?: string }).code})`);
    }
  }
}

export class LeituraDeAudioLocal implements LeituraDeAudio {
  constructor(private readonly pasta: string | undefined) {}

  async ler(referencia: string): Promise<Uint8Array | undefined> {
    if (!this.pasta || !/^[a-z0-9_-]+\.ogg$/i.test(referencia)) return undefined;
    try {
      return await readFile(caminhoDoAudio(this.pasta, referencia));
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw erro;
    }
  }
}

import { execFile } from 'node:child_process';
import { access } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { promisify } from 'node:util';
import type { Transcricao, Transcritor } from '@produdoc/aplicacao';

const executar = promisify(execFile);

export interface OpcoesDoFasterWhisper {
  pastaDeAudios: string;
  /** Interpretador com o pacote faster-whisper instalado. */
  python: string;
  script: string;
  tempoLimiteMs?: number;
}

/**
 * Transcreve na própria máquina (ADR 0005). A referência é o nome de um arquivo na pasta de áudios.
 * Ela vem de fora (webhook), então nada que não seja um nome simples de arquivo é aceito.
 */
export class TranscritorFasterWhisper implements Transcritor {
  constructor(private readonly opcoes: OpcoesDoFasterWhisper) {}

  async transcrever(referenciaDoAudio: string): Promise<Transcricao> {
    try {
      return await this.rodar(referenciaDoAudio);
    } catch (erro) {
      // Só o código do erro: a saída do processo pode conter fala do agricultor.
      const { code, name } = erro as { code?: unknown; name?: string };
      console.error(`[transcricao] falhou (${String(code ?? name)})`);
      throw new Error('não foi possível transcrever o áudio', { cause: erro });
    }
  }

  private async rodar(referencia: string): Promise<Transcricao> {
    if (referencia !== basename(referencia) || /^[.-]/.test(referencia)) {
      throw new Error('referência de áudio inválida');
    }
    const caminho = join(this.opcoes.pastaDeAudios, referencia);
    await access(caminho);
    const { stdout } = await executar(this.opcoes.python, [this.opcoes.script, caminho], {
      timeout: this.opcoes.tempoLimiteMs ?? 120_000,
    });
    const saida = JSON.parse(stdout) as Partial<Transcricao>;
    if (typeof saida.texto !== 'string' || typeof saida.confianca !== 'number') {
      throw new Error('saída inesperada do script de transcrição');
    }
    return { texto: saida.texto, confianca: saida.confianca };
  }
}

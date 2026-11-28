import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const EXTENSOES_DE_AUDIO = /\.(ogg|opus|mp3|m4a|wav)$/i;
const UM_DIA_MS = 86_400_000;

/** Apaga o áudio bruto mais velho que o prazo. Só mexe em arquivos de áudio. Devolve quantos apagou. */
export async function apagarAudiosVencidos(
  pasta: string,
  dias: number,
  agora: Date,
): Promise<number> {
  const limite = agora.getTime() - dias * UM_DIA_MS;
  let apagados = 0;
  for (const item of await readdir(pasta, { withFileTypes: true })) {
    if (!item.isFile() || !EXTENSOES_DE_AUDIO.test(item.name)) continue;
    const caminho = join(pasta, item.name);
    if ((await stat(caminho)).mtimeMs >= limite) continue;
    await unlink(caminho);
    apagados += 1;
  }
  return apagados;
}

import { DIAS_DE_RETENCAO_DO_AUDIO } from '@produdoc/aplicacao';
import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';

const EXTENSOES_DE_AUDIO = /\.(ogg|opus|mp3|m4a|wav)$/i;
const UM_DIA_MS = 86_400_000;

/** `AUDIO_RETENCAO_DIAS` só encurta o prazo prometido no consentimento. */
export function diasDeRetencao(configurado: string | undefined): number {
  const dias = Number(configurado || DIAS_DE_RETENCAO_DO_AUDIO);
  if (!Number.isFinite(dias) || dias < 0 || dias > DIAS_DE_RETENCAO_DO_AUDIO) {
    throw new Error(`AUDIO_RETENCAO_DIAS inválido: use de 0 a ${DIAS_DE_RETENCAO_DO_AUDIO}`);
  }
  return dias;
}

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

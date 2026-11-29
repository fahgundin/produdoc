import { inflateSync } from 'node:zlib';

/** Páginas do PDF (objetos `/Type /Page`, sem contar o `/Pages`). */
export const paginasDoPdf = (pdf: Uint8Array): number =>
  Buffer.from(pdf)
    .toString('latin1')
    .match(/\/Type \/Page\b/g)?.length ?? 0;

/**
 * Texto desenhado num PDF com as fontes padrão (WinAnsi), sem os espaços: o suficiente para conferir o
 * que saiu e o que não saiu, sem depender de onde as linhas quebram.
 */
export function textoDoPdf(pdf: Uint8Array): string {
  const bruto = Buffer.from(pdf).toString('latin1');
  const ansi = new TextDecoder('windows-1252');
  let texto = '';
  for (const [, fluxo] of bruto.matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
    const conteudo = inflateSync(Buffer.from(fluxo!, 'latin1')).toString('latin1');
    for (const [, trechos] of conteudo.matchAll(/\[([^\]]*)\] TJ/g)) {
      for (const [, hex] of trechos!.matchAll(/<([0-9a-f]*)>/g)) {
        texto += ansi.decode(Buffer.from(hex!, 'hex'));
      }
    }
  }
  return semEspacos(texto);
}

export const semEspacos = (texto: string) => texto.replace(/\s/g, '');

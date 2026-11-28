import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';
import type { CifradorDeSenha } from '@produdoc/aplicacao';

const scrypt = (senha: string, sal: Buffer, tamanho: number, opcoes: ScryptOptions) =>
  new Promise<Buffer>((ok, falha) =>
    scryptCb(senha, sal, tamanho, opcoes, (e, chave) => (e ? falha(e) : ok(chave))),
  );

const TAMANHO = 64;
const OPCOES: ScryptOptions = { N: 16384, r: 8, p: 1 };

/** Senha cifrada com scrypt e sal aleatório. Formato: `scrypt$<sal base64>$<hash base64>`. */
export class CifradorScrypt implements CifradorDeSenha {
  async cifrar(senha: string): Promise<string> {
    const sal = randomBytes(16);
    const hash = await scrypt(senha, sal, TAMANHO, OPCOES);
    return `scrypt$${sal.toString('base64')}$${hash.toString('base64')}`;
  }

  async conferir(senha: string, cifrada: string): Promise<boolean> {
    const [algoritmo, sal, hash] = cifrada.split('$');
    if (algoritmo !== 'scrypt' || !sal || !hash) return false;
    const esperado = Buffer.from(hash, 'base64');
    const obtido = await scrypt(senha, Buffer.from(sal, 'base64'), esperado.length, OPCOES);
    return obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
  }
}

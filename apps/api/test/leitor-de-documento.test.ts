import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  classificar,
  LeitorDeDocumentoOcr,
} from '../src/adaptadores/saida/leitor-de-documento-ocr';

let pasta: string;
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'produdoc-ocr-teste-'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(pasta, { recursive: true, force: true });
});

/** Programa falso no lugar de tesseract/poppler. */
const programa = async (nome: string, corpo: string) => {
  const caminho = join(pasta, nome);
  await writeFile(caminho, `#!/bin/sh\n${corpo}\n`);
  await chmod(caminho, 0o755);
  return caminho;
};

describe('classificar (textos fictícios)', () => {
  it.each([
    ['Recibo de inscrição no Cadastro Ambiental Rural', 'car'],
    ['CADASTRO NACIONAL DA AGRICULTURA FAMILIAR', 'caf'],
    ['Contrato de arrendamento rural', 'comprovante-terra'],
    ['Carteira Nacional de Habilitação CPF 000', 'identidade'],
    ['Fatura de energia elétrica', 'comprovante-residencia'],
    ['Cadastro de Pessoas Físicas', 'cpf'],
    ['bom dia', undefined],
  ])('%s → %s', (texto, tipo) => expect(classificar(texto)).toBe(tipo));
});

describe('LeitorDeDocumentoOcr', () => {
  const leitor = async (pdftotext = 'true') =>
    new LeitorDeDocumentoOcr(pasta, {
      tesseract: await programa('tesseract', 'echo "Cadastro Ambiental Rural"'),
      pdftotext: await programa('pdftotext', pdftotext),
      pdftoppm: await programa('pdftoppm', 'true'),
    });

  it('lê imagem, PDF com texto e PDF escaneado', async () => {
    expect(await (await leitor()).identificar('a.jpg')).toBe('car');
    const digital = await leitor('echo "Carteira de Identidade"');
    expect(await digital.identificar('a.pdf')).toBe('identidade');
    expect(await (await leitor()).identificar('a.pdf')).toBe('car');
  });

  it('programa ausente ou referência fora da pasta: não identifica', async () => {
    const semPrograma = new LeitorDeDocumentoOcr(pasta, {
      tesseract: '/nao/existe',
      pdftotext: '/nao/existe',
      pdftoppm: '/nao/existe',
    });
    expect(await semPrograma.identificar('a.jpg')).toBeUndefined();
    expect(await (await leitor()).identificar('../a.jpg')).toBeUndefined();
  });
});

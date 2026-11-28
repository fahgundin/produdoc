import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

  it('quando a leitura padrão não reconhece, tenta o modo de texto esparso', async () => {
    const comPsm = new LeitorDeDocumentoOcr(pasta, {
      tesseract: await programa(
        'tesseract',
        'case "$*" in *"--psm 11"*) echo "Carteira Nacional de Habilitacao";; *) echo "filiacao";; esac',
      ),
      pdftotext: await programa('pdftotext', 'true'),
      pdftoppm: await programa('pdftoppm', 'true'),
    });
    expect(await comPsm.identificar('a.jpg')).toBe('identidade');
    expect(await comPsm.identificar('a.pdf')).toBe('identidade');
  });

  it('reconhecido de primeira não é lido de novo', async () => {
    const umaVez = await leitor();
    const registro = join(pasta, 'chamadas');
    await programa('tesseract', `echo x >> ${registro}\necho "Cadastro Ambiental Rural"`);
    await umaVez.identificar('a.jpg');
    expect(await readFile(registro, 'utf8')).toBe('x\n');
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

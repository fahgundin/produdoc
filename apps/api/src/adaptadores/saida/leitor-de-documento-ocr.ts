import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { LeitorDeDocumento } from '@produdoc/aplicacao';
import type { TipoDeDocumento } from '@produdoc/dominio';
import { caminhoDoAudio as caminhoSeguro } from './audios-locais';

const executar = promisify(execFile);

// Do mais específico ao mais genérico: RG e CNH também trazem o número do CPF.
const REGRAS: [TipoDeDocumento, RegExp][] = [
  ['car', /cadastro ambiental rural/],
  ['caf', /cadastro nacional da agricultura familiar/],
  [
    'comprovante-terra',
    /escritura|matricula do imovel|contrato de (arrendamento|comodato|parceria)|declaracao de posse|titulo de dominio/,
  ],
  ['identidade', /carteira de identidade|registro geral|carteira nacional de habilitacao/],
  [
    'comprovante-residencia',
    /energia eletrica|conta de (luz|agua|energia)|comprovante de residencia/,
  ],
  ['cpf', /cadastro de pessoas fisicas/],
];

export function classificar(texto: string): TipoDeDocumento | undefined {
  const limpo = texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return REGRAS.find(([, regra]) => regra.test(limpo))?.[0];
}

export interface ProgramasDeLeitura {
  tesseract: string;
  pdftotext: string;
  pdftoppm: string;
}

/**
 * Lê foto ou PDF na própria máquina (tesseract e poppler) e classifica por palavras-chave. O texto lido
 * não é guardado nem registrado.
 */
export class LeitorDeDocumentoOcr implements LeitorDeDocumento {
  constructor(
    private readonly pasta: string,
    private readonly programas: ProgramasDeLeitura = {
      tesseract: 'tesseract',
      pdftotext: 'pdftotext',
      pdftoppm: 'pdftoppm',
    },
  ) {}

  async identificar(referencia: string): Promise<TipoDeDocumento | undefined> {
    try {
      const caminho = caminhoSeguro(this.pasta, referencia);
      return classificar(
        referencia.endsWith('.pdf') ? await this.lerPdf(caminho) : await this.lerImagem(caminho),
      );
    } catch (erro) {
      console.error(`[ocr] falhou (${String((erro as { code?: unknown }).code)})`);
      return undefined;
    }
  }

  private async rodar(programa: string, args: string[]): Promise<string> {
    const { stdout } = await executar(programa, args, { timeout: 30_000 });
    return stdout;
  }

  private lerImagem(caminho: string): Promise<string> {
    return this.rodar(this.programas.tesseract, [caminho, 'stdout', '-l', 'por']);
  }

  /** PDF digital tem texto; o escaneado vira imagem da primeira página. */
  private async lerPdf(caminho: string): Promise<string> {
    const texto = await this.rodar(this.programas.pdftotext, ['-l', '2', caminho, '-']);
    if (texto.trim()) return texto;
    const pasta = await mkdtemp(join(tmpdir(), 'produdoc-ocr-'));
    try {
      const base = join(pasta, 'pagina');
      await this.rodar(this.programas.pdftoppm, [
        '-r',
        '200',
        '-png',
        '-singlefile',
        caminho,
        base,
      ]);
      return await this.lerImagem(`${base}.png`);
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
  }
}

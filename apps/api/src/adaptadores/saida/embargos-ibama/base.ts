import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * Um termo de embargo ativo, indexado pelo documento do autuado (CPF com 11 dígitos ou CNPJ com 14).
 * Guarda o mínimo: o nome do autuado NUNCA entra na base.
 */
export interface TermoIndexado {
  documento: string;
  numero: string;
  data?: string;
  uf?: string;
  municipio?: string;
}

/** Arquivo da base indexada, gerado por `embargos:atualizar` e lido pela API. */
export interface BaseDeEmbargos {
  versao: 1;
  /** `AAAA-MM-DD`: publicação da base do Ibama que originou este arquivo. */
  dataDaBase: string;
  /** Quando este arquivo foi gerado (ISO). */
  geradaEm: string;
  termos: TermoIndexado[];
}

export async function lerBase(caminho: string): Promise<BaseDeEmbargos> {
  const base = JSON.parse(await readFile(caminho, 'utf-8')) as Partial<BaseDeEmbargos>;
  if (base.versao !== 1 || typeof base.dataDaBase !== 'string' || !Array.isArray(base.termos)) {
    throw new Error('Arquivo de base de embargos em formato inesperado');
  }
  return base as BaseDeEmbargos;
}

/** Grava num arquivo temporário e renomeia: quem lê nunca vê a base pela metade. */
export async function gravarBase(caminho: string, base: BaseDeEmbargos): Promise<void> {
  await mkdir(dirname(caminho), { recursive: true });
  const temporario = `${caminho}.${process.pid}.tmp`;
  await writeFile(temporario, JSON.stringify(base));
  await rename(temporario, caminho);
}

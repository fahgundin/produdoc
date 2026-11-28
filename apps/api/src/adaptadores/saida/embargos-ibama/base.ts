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

/**
 * Folga para a data da base estar "no futuro". A comparação é toda em UTC: "hoje" é a data UTC de `agora`,
 * e vale a data de até 1 dia à frente dela. Isso tolera quem já está no dia seguinte (fusos à frente de
 * UTC) e não é uma folga para o horário de Brasília, que fica atrás de UTC.
 */
export const FOLGA_DE_DATA_FUTURA_DIAS = 1;
const DIA_EM_MS = 86_400_000;

/** `AAAA-MM-DD` de um calendário real (recusa `27/11/2026`, `2026-02-31`, vazio e lixo). */
export function dataDaBaseValida(texto: unknown): texto is string {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const data = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === texto;
}

/** Idade da base em dias inteiros (negativa se a data é futura). `NaN` se a data é inválida. */
export function idadeDaBaseEmDias(dataDaBase: string, agora: Date): number {
  return Math.floor((agora.getTime() - new Date(`${dataDaBase}T00:00:00Z`).getTime()) / DIA_EM_MS);
}

/** A data está mais de `FOLGA_DE_DATA_FUTURA_DIAS` à frente de `agora`? */
export const dataNoFuturo = (dataDaBase: string, agora: Date): boolean =>
  idadeDaBaseEmDias(dataDaBase, agora) < -FOLGA_DE_DATA_FUTURA_DIAS;

const exigirDataDaBase = (data: unknown) => {
  if (!dataDaBaseValida(data)) {
    throw new Error(`Base de embargos com dataDaBase inválida: ${JSON.stringify(data)}`);
  }
};

export async function lerBase(caminho: string): Promise<BaseDeEmbargos> {
  const base = JSON.parse(await readFile(caminho, 'utf-8')) as Partial<BaseDeEmbargos>;
  if (base.versao !== 1 || !Array.isArray(base.termos)) {
    throw new Error('Arquivo de base de embargos em formato inesperado');
  }
  exigirDataDaBase(base.dataDaBase);
  return base as BaseDeEmbargos;
}

/** Grava num arquivo temporário e renomeia: quem lê nunca vê a base pela metade. */
export async function gravarBase(caminho: string, base: BaseDeEmbargos): Promise<void> {
  exigirDataDaBase(base.dataDaBase);
  await mkdir(dirname(caminho), { recursive: true });
  const temporario = `${caminho}.${process.pid}.tmp`;
  await writeFile(temporario, JSON.stringify(base));
  await rename(temporario, caminho);
}

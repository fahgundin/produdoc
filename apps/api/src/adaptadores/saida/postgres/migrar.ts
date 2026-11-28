import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';

const PASTA = fileURLToPath(new URL('./migracoes/', import.meta.url));
/** Chave do advisory lock: impede duas instâncias migrando ao mesmo tempo. */
const TRAVA = 4_242_001;

/**
 * Aplica, em ordem, as migrations `NNNN_nome.sql` ainda não aplicadas.
 * Cada uma roda numa transação. Migrations aplicadas nunca são editadas: correção = migration nova.
 */
export async function migrar(pool: Pool): Promise<string[]> {
  const cliente = await pool.connect();
  try {
    await cliente.query('select pg_advisory_lock($1)', [TRAVA]);
    await cliente.query(
      'create table if not exists migracoes (versao text primary key, aplicada_em timestamptz not null default now())',
    );
    const { rows } = await cliente.query<{ versao: string }>('select versao from migracoes');
    const aplicadas = new Set(rows.map((r) => r.versao));
    const arquivos = (await readdir(PASTA)).filter((a) => /^\d{4}_.+\.sql$/.test(a)).sort();
    const novas: string[] = [];
    for (const arquivo of arquivos) {
      const versao = arquivo.replace(/\.sql$/, '');
      if (aplicadas.has(versao)) continue;
      await cliente.query('begin');
      try {
        await cliente.query(await readFile(`${PASTA}${arquivo}`, 'utf8'));
        await cliente.query('insert into migracoes (versao) values ($1)', [versao]);
        await cliente.query('commit');
        novas.push(versao);
      } catch (erro) {
        await cliente.query('rollback');
        throw erro;
      }
    }
    return novas;
  } finally {
    await cliente.query('select pg_advisory_unlock($1)', [TRAVA]).catch(() => undefined);
    cliente.release();
  }
}
